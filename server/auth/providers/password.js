import crypto from 'node:crypto';
import { AppError, NotFoundError } from '../../errors.js';
import { t } from '../../i18n.js';
import {
    buildClearSessionCookie,
    buildSessionCookie,
    createSessionToken,
    hashSessionToken,
    isValidEmail,
    normalizeEmail,
    parseCookieHeader,
    publicUser,
} from '../shared.js';

export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(password), salt, 64);
    return `scrypt$${salt}$${derived.toString('hex')}`;
}

export function verifyPassword(password, stored) {
    try {
        const [scheme, salt, hash] = String(stored ?? '').split('$');
        if (scheme !== 'scrypt' || !salt || !hash) return false;
        const expected = Buffer.from(hash, 'hex');
        const derived = crypto.scryptSync(String(password), salt, 64);
        if (expected.length !== derived.length) return false;
        return crypto.timingSafeEqual(derived, expected);
    } catch {
        return false;
    }
}

function validationResponse(res, field, messageKey, lang) {
    const message = t(lang, messageKey);
    res.status(422).json({ message, errors: { [field]: [message] } });
}

function passwordErrorKey(value) {
    if (value === undefined || value === null || value === '') return 'validation.required';
    if (typeof value !== 'string') return 'validation.string';
    if (value.length < 8) return 'auth.password_too_short';
    if (value.length > 200) return 'auth.password_too_long';
    return null;
}

function validateAccountInput(body, lang = 'en') {
    const data = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
    const nameInput = data.name ?? data.displayName ?? data.display_name;
    if (nameInput !== undefined && nameInput !== null && typeof nameInput !== 'string') {
        return { ok: false, field: 'name', message: 'validation.string' };
    }
    const name = typeof nameInput === 'string' ? nameInput.trim() : '';
    if (name.length > 80) return { ok: false, field: 'name', message: 'auth.name_too_long' };

    if (
        data.email === undefined ||
        data.email === null ||
        typeof data.email !== 'string' ||
        data.email.trim() === ''
    ) {
        return { ok: false, field: 'email', message: 'validation.required' };
    }
    const email = normalizeEmail(data.email);
    if (!isValidEmail(email)) return { ok: false, field: 'email', message: 'auth.invalid_email' };

    const passwordMessage = passwordErrorKey(data.password);
    if (passwordMessage) return { ok: false, field: 'password', message: passwordMessage };
    return { ok: true, name: name || email.split('@')[0], email, password: data.password };
}

export function createPasswordProvider({ db, config }) {
    const authConfig = config?.auth || {};
    const sessionMaxAgeSeconds =
        Math.max(1, Number(authConfig.sessionDays) || 30) * 24 * 60 * 60;
    const loginAttempts = new Map();

    function loginRateKey(req) {
        const header = (name) =>
            typeof req?.get === 'function' ? req.get(name) : req?.headers?.[name.toLowerCase()];
        const cf = header('cf-connecting-ip');
        const forwarded = header('x-forwarded-for');
        return String(cf || String(forwarded ?? '').split(',')[0].trim() || req?.ip || 'unknown');
    }

    function isLoginBlocked(key, now = Date.now()) {
        const entry = loginAttempts.get(key);
        if (!entry) return false;
        if (entry.resetAt <= now) {
            loginAttempts.delete(key);
            return false;
        }
        return entry.count >= 20;
    }

    function recordLoginFailure(key, now = Date.now()) {
        const current = loginAttempts.get(key);
        loginAttempts.set(
            key,
            current && current.resetAt > now
                ? { count: current.count + 1, resetAt: current.resetAt }
                : { count: 1, resetAt: now + 5 * 60 * 1000 },
        );
    }

    function authPayload(req) {
        const user = publicUser(req.user);
        const userCount = db.countUsers();
        return {
            mode: 'password',
            authenticated: Boolean(user),
            user,
            registrationEnabled: Boolean(authConfig.registrationEnabled),
            registrationAvailable:
                Boolean(authConfig.registrationEnabled) || userCount === 0,
            bootstrapRequired: userCount === 0,
            canManageUsers: user?.role === 'owner',
        };
    }

    function createSessionForUser(req, res, userId) {
        const token = createSessionToken();
        const tokenHash = hashSessionToken(token);
        db.createSession(
            userId,
            tokenHash,
            new Date(Date.now() + sessionMaxAgeSeconds * 1000),
        );
        res.setHeader(
            'Set-Cookie',
            buildSessionCookie(req, token, sessionMaxAgeSeconds, authConfig),
        );
        return tokenHash;
    }

    function requireOwner(req) {
        if (!req.user) {
            throw new AppError(t(req.lang, 'auth.required'), { status: 401 });
        }
        if (req.user.role !== 'owner') {
            throw new AppError(t(req.lang, 'auth.forbidden'), { status: 403 });
        }
    }

    return {
        id: 'password',
        protectsApi: true,
        async authenticate(req) {
            const token = parseCookieHeader(req?.headers?.cookie);
            if (!token) return { user: null, sessionTokenHash: null };
            const tokenHash = hashSessionToken(token);
            const user = db.getSessionUser(tokenHash);
            return { user, sessionTokenHash: user ? tokenHash : null };
        },
        mountRoutes(app) {
            app.get('/api/auth/me', (req, res) => {
                res.json(authPayload(req));
            });

            app.post('/api/auth/register', (req, res) => {
                const lang = req.lang;
                const userCount = db.countUsers();
                if (userCount > 0 && !authConfig.registrationEnabled) {
                    throw new AppError(t(lang, 'auth.registration_disabled'), { status: 403 });
                }
                const check = validateAccountInput(req.body, lang);
                if (!check.ok) return validationResponse(res, check.field, check.message, lang);
                if (db.getUserByEmail(check.email)) {
                    throw new AppError(t(lang, 'auth.email_taken'), { status: 409, field: 'email' });
                }
                const user = db.createUser({
                    email: check.email,
                    displayName: check.name,
                    passwordHash: hashPassword(check.password),
                    role: userCount === 0 ? 'owner' : 'member',
                });
                if (userCount === 0) db.claimLegacyGames(user.id);
                createSessionForUser(req, res, user.id);
                req.user = user;
                res.status(201).json(authPayload(req));
            });

            app.post('/api/auth/login', (req, res) => {
                const lang = req.lang;
                const body =
                    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
                        ? req.body
                        : {};
                const email = normalizeEmail(body.email);
                const password = typeof body.password === 'string' ? body.password : '';
                if (!email || !password) {
                    throw new AppError(t(lang, 'auth.invalid_credentials'), { status: 401 });
                }
                const rateKey = loginRateKey(req);
                if (isLoginBlocked(rateKey)) {
                    throw new AppError(t(lang, 'auth.too_many_attempts'), { status: 429 });
                }
                const userRecord = db.getUserAuthByEmail(email);
                const valid =
                    Boolean(userRecord?.password_hash) &&
                    verifyPassword(password, userRecord.password_hash);
                if (!valid) {
                    recordLoginFailure(rateKey);
                    throw new AppError(t(lang, 'auth.invalid_credentials'), { status: 401 });
                }
                loginAttempts.delete(rateKey);
                db.deleteExpiredSessions();
                createSessionForUser(req, res, userRecord.id);
                req.user = db.getUser(userRecord.id);
                res.json(authPayload(req));
            });

            app.post('/api/auth/logout', (req, res) => {
                if (req.authSessionHash) db.deleteSession(req.authSessionHash);
                res.setHeader('Set-Cookie', buildClearSessionCookie(req, authConfig));
                res.status(204).end();
            });

            app.get('/api/users', (req, res) => {
                requireOwner(req);
                res.json(db.listUsers());
            });

            app.post('/api/users', (req, res) => {
                requireOwner(req);
                const lang = req.lang;
                const check = validateAccountInput(req.body, lang);
                if (!check.ok) return validationResponse(res, check.field, check.message, lang);
                if (db.getUserByEmail(check.email)) {
                    throw new AppError(t(lang, 'auth.email_taken'), { status: 409, field: 'email' });
                }
                const user = db.createUser({
                    email: check.email,
                    displayName: check.name,
                    passwordHash: hashPassword(check.password),
                    role: 'member',
                });
                res.status(201).json(user);
            });

            app.patch('/api/users/:id/password', (req, res) => {
                requireOwner(req);
                const lang = req.lang;
                const id = Number(req.params.id);
                if (!Number.isInteger(id)) throw new NotFoundError(t(lang, 'auth.user_not_found'));
                const target = db.getUser(id);
                if (!target) throw new NotFoundError(t(lang, 'auth.user_not_found'));
                const body =
                    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
                        ? req.body
                        : {};
                const passwordMessage = passwordErrorKey(body.password);
                if (passwordMessage) {
                    return validationResponse(res, 'password', passwordMessage, lang);
                }
                db.updateUserPassword(id, hashPassword(body.password));
                db.deleteUserSessions(id);
                res.json({ ok: true });
            });

            app.delete('/api/users/:id', (req, res) => {
                requireOwner(req);
                const lang = req.lang;
                const id = Number(req.params.id);
                if (!Number.isInteger(id)) throw new NotFoundError(t(lang, 'auth.user_not_found'));
                if (req.user && id === req.user.id) {
                    throw new AppError(t(lang, 'auth.cannot_delete_self'), { status: 422 });
                }
                const target = db.getUser(id);
                if (!target) throw new NotFoundError(t(lang, 'auth.user_not_found'));
                if (target.role === 'owner') {
                    throw new AppError(t(lang, 'auth.cannot_delete_owner'), { status: 422 });
                }
                db.deleteUser(id);
                res.status(204).end();
            });
        },
    };
}
