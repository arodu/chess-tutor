import crypto from 'node:crypto';
import { AppError } from '../../errors.js';
import { t } from '../../i18n.js';
import {
    buildClearSessionCookie,
    buildSessionCookie,
    createSessionToken,
    hashSessionToken,
    isSecureCookie,
    isValidEmail,
    normalizeEmail,
    parseCookieHeader,
    publicUser,
} from '../shared.js';
import { verifyJwt } from '../jwt.js';

const OIDC_STATE_COOKIE = 'chess_tutor_oidc_state';
const discoveryCache = new Map();

export function clearOidcDiscoveryCache() {
    discoveryCache.clear();
}

async function getDiscovery(issuerUrl, fetchImpl, lang) {
    const issuer = String(issuerUrl ?? '')
        .trim()
        .replace(/\/+$/, '');
    const cached = discoveryCache.get(issuer);
    if (cached && cached.expiresAt > Date.now()) return cached.discovery;

    let response;
    try {
        response = await fetchImpl(`${issuer}/.well-known/openid-configuration`, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(10000),
        });
    } catch {
        throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    }
    if (!response.ok) throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    let discovery;
    try {
        discovery = await response.json();
    } catch {
        throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    }
    if (
        !discovery ||
        typeof discovery.authorization_endpoint !== 'string' ||
        typeof discovery.token_endpoint !== 'string' ||
        typeof discovery.jwks_uri !== 'string'
    ) {
        throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    }
    discoveryCache.set(issuer, { discovery, expiresAt: Date.now() + 60 * 60 * 1000 });
    return discovery;
}

function stateCookie(req, value, maxAgeSeconds, authConfig) {
    const parts = [
        `${OIDC_STATE_COOKIE}=${encodeURIComponent(value)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${maxAgeSeconds}`,
    ];
    if (isSecureCookie(req, authConfig)) parts.push('Secure');
    return parts.join('; ');
}

function header(req, name) {
    if (typeof req?.get === 'function') return req.get(name);
    return req?.headers?.[name.toLowerCase()] ?? null;
}

function requestProto(req) {
    if (req?.secure) return 'https';
    const forwarded = String(header(req, 'x-forwarded-proto') ?? '')
        .split(',')[0]
        .trim()
        .toLowerCase();
    if (forwarded === 'https') return 'https';
    if (/"scheme"\s*:\s*"https"/i.test(String(header(req, 'cf-visitor') ?? ''))) return 'https';
    return 'http';
}

function redirectUriFor(req, oidc) {
    if (oidc.redirectUri) return oidc.redirectUri;
    const host = header(req, 'x-forwarded-host') || header(req, 'host') || 'localhost';
    return `${requestProto(req)}://${host}/api/auth/oidc/callback`;
}

function postLoginUrl(redirectUri) {
    try {
        const url = new URL(redirectUri);
        url.pathname = url.pathname.replace(/\/api\/auth\/oidc\/callback\/?$/, '/');
        url.search = '';
        url.hash = '';
        return url.toString();
    } catch {
        return '/';
    }
}

export function createOidcProvider({ db, config, fetchImpl = globalThis.fetch }) {
    const authConfig = config?.auth || {};
    const oidc = authConfig.oidc || {};
    for (const [key, env] of [
        ['issuerUrl', 'OIDC_ISSUER_URL'],
        ['clientId', 'OIDC_CLIENT_ID'],
        ['clientSecret', 'OIDC_CLIENT_SECRET'],
    ]) {
        if (!oidc[key]) {
            throw new Error(`[chess-tutor] ${env} is required when AUTH_MODE=oidc`);
        }
    }
    const sessionMaxAgeSeconds =
        Math.max(1, Number(authConfig.sessionDays) || 30) * 24 * 60 * 60;
    const providerName = oidc.providerName || 'SSO';
    const scopes = oidc.scopes || 'openid email profile';

    function authPayload(req) {
        const user = publicUser(req.user);
        return {
            mode: 'oidc',
            authenticated: Boolean(user),
            user,
            registrationEnabled: false,
            registrationAvailable: false,
            bootstrapRequired: false,
            canManageUsers: false,
            providerName,
        };
    }

    function createSessionForUser(req, res, userId, extraCookies = []) {
        const token = createSessionToken();
        const tokenHash = hashSessionToken(token);
        db.createSession(
            userId,
            tokenHash,
            new Date(Date.now() + sessionMaxAgeSeconds * 1000),
        );
        res.setHeader('Set-Cookie', [
            ...extraCookies,
            buildSessionCookie(req, token, sessionMaxAgeSeconds, authConfig),
        ]);
    }

    function redirectError(req, res, redirectUri) {
        res.setHeader('Set-Cookie', [stateCookie(req, '', 0, authConfig)]);
        const target = new URL(postLoginUrl(redirectUri));
        target.searchParams.set('auth_error', 'oidc');
        res.redirect(302, target.toString());
    }

    const wrap = (handler) => (req, res, next) => {
        Promise.resolve(handler(req, res, next)).catch(next);
    };

    return {
        id: 'oidc',
        protectsApi: true,
        providerName,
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

            app.get(
                '/api/auth/oidc/login',
                wrap(async (req, res) => {
                    const lang = req.lang;
                    const discovery = await getDiscovery(oidc.issuerUrl, fetchImpl, lang);
                    const redirectUri = redirectUriFor(req, oidc);
                    const state = crypto.randomBytes(24).toString('base64url');
                    const nonce = crypto.randomBytes(24).toString('base64url');
                    const codeVerifier = crypto.randomBytes(48).toString('base64url');
                    const codeChallenge = crypto
                        .createHash('sha256')
                        .update(codeVerifier)
                        .digest('base64url');
                    db.saveAuthState(
                        'oidc',
                        state,
                        { nonce, code_verifier: codeVerifier, redirect_uri: redirectUri },
                        new Date(Date.now() + 10 * 60 * 1000),
                    );
                    res.setHeader('Set-Cookie', stateCookie(req, state, 600, authConfig));
                    const url = new URL(discovery.authorization_endpoint);
                    url.searchParams.set('client_id', oidc.clientId);
                    url.searchParams.set('redirect_uri', redirectUri);
                    url.searchParams.set('response_type', 'code');
                    url.searchParams.set('scope', scopes);
                    url.searchParams.set('state', state);
                    url.searchParams.set('nonce', nonce);
                    url.searchParams.set('code_challenge', codeChallenge);
                    url.searchParams.set('code_challenge_method', 'S256');
                    res.redirect(302, url.toString());
                }),
            );

            app.get(
                '/api/auth/oidc/callback',
                wrap(async (req, res) => {
                    const lang = req.lang;
                    const fallbackRedirect = oidc.redirectUri || redirectUriFor(req, oidc);
                    const state = typeof req.query.state === 'string' ? req.query.state : '';
                    const cookieState = parseCookieHeader(
                        req.headers?.cookie,
                        OIDC_STATE_COOKIE,
                    );
                    const saved =
                        state && cookieState === state ? db.consumeAuthState('oidc', state) : null;
                    const redirectUri = saved?.redirect_uri || fallbackRedirect;
                    if (!saved || typeof req.query.error === 'string') {
                        return redirectError(req, res, redirectUri);
                    }
                    const code = typeof req.query.code === 'string' ? req.query.code : '';
                    if (!code) return redirectError(req, res, redirectUri);

                    try {
                        const discovery = await getDiscovery(oidc.issuerUrl, fetchImpl, lang);
                        let tokenResponse;
                        try {
                            tokenResponse = await fetchImpl(discovery.token_endpoint, {
                                method: 'POST',
                                headers: {
                                    Accept: 'application/json',
                                    'Content-Type': 'application/x-www-form-urlencoded',
                                },
                                body: new URLSearchParams({
                                    grant_type: 'authorization_code',
                                    code,
                                    redirect_uri: saved.redirect_uri,
                                    client_id: oidc.clientId,
                                    client_secret: oidc.clientSecret,
                                    code_verifier: saved.code_verifier,
                                }).toString(),
                                signal: AbortSignal.timeout(10000),
                            });
                        } catch {
                            return redirectError(req, res, redirectUri);
                        }
                        if (!tokenResponse.ok) return redirectError(req, res, redirectUri);
                        let tokens;
                        try {
                            tokens = await tokenResponse.json();
                        } catch {
                            return redirectError(req, res, redirectUri);
                        }
                        if (typeof tokens?.id_token !== 'string') {
                            return redirectError(req, res, redirectUri);
                        }
                        const idClaims = await verifyJwt(tokens.id_token, {
                            jwksUri: discovery.jwks_uri,
                            issuer: discovery.issuer || oidc.issuerUrl,
                            audience: oidc.clientId,
                            nonce: saved.nonce,
                            fetchImpl,
                            lang,
                        });
                        if (!idClaims) return redirectError(req, res, redirectUri);

                        let email = idClaims.email;
                        if (
                            (!email || typeof email !== 'string') &&
                            tokens.access_token &&
                            discovery.userinfo_endpoint
                        ) {
                            try {
                                const infoResponse = await fetchImpl(
                                    discovery.userinfo_endpoint,
                                    {
                                        headers: {
                                            Accept: 'application/json',
                                            Authorization: `Bearer ${tokens.access_token}`,
                                        },
                                        signal: AbortSignal.timeout(10000),
                                    },
                                );
                                if (infoResponse.ok) {
                                    const info = await infoResponse.json();
                                    if (typeof info?.email === 'string') email = info.email;
                                }
                            } catch {
                                // Missing email will fail below.
                            }
                        }
                        const normalized = normalizeEmail(email);
                        if (!isValidEmail(normalized)) return redirectError(req, res, redirectUri);

                        let user = db.getUserByEmail(normalized);
                        if (!user) {
                            const first = db.countUsers() === 0;
                            try {
                                user = db.createUser({
                                    email: normalized,
                                    displayName:
                                        (typeof idClaims.name === 'string' &&
                                            idClaims.name.trim()) ||
                                        normalized.split('@')[0],
                                    passwordHash: null,
                                    role: first ? 'owner' : 'member',
                                });
                                if (first) db.claimLegacyGames(user.id);
                            } catch (error) {
                                user = db.getUserByEmail(normalized);
                                if (!user) throw error;
                            }
                        }
                        createSessionForUser(req, res, user.id, [
                            stateCookie(req, '', 0, authConfig),
                        ]);
                        res.redirect(302, postLoginUrl(redirectUri));
                    } catch {
                        return redirectError(req, res, redirectUri);
                    }
                }),
            );

            app.post('/api/auth/logout', (req, res) => {
                if (req.authSessionHash) db.deleteSession(req.authSessionHash);
                res.setHeader('Set-Cookie', buildClearSessionCookie(req, authConfig));
                res.status(204).end();
            });
            for (const pathname of ['/api/auth/login', '/api/auth/register']) {
                app.post(pathname, (req, res) => {
                    throw new AppError(t(req.lang, 'auth.password_only'), { status: 403 });
                });
            }
        },
    };
}
