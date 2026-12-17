import crypto from 'node:crypto';
import { AppError } from '../../errors.js';
import { t } from '../../i18n.js';
import {
    isValidEmail,
    normalizeEmail,
    publicUser,
} from '../shared.js';

const cloudflareKeyCache = new Map();

export function clearCloudflareAccessKeyCache() {
    cloudflareKeyCache.clear();
}

export async function fetchCloudflareAccessKeys(
    teamDomain,
    fetchImpl = globalThis.fetch,
    lang = 'en',
) {
    const domain = String(teamDomain ?? '')
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/\/+$/, '');
    if (!domain) {
        throw new AppError(t(lang, 'auth.cloudflare_unavailable'), { status: 503 });
    }
    const cached = cloudflareKeyCache.get(domain);
    if (cached && cached.expiresAt > Date.now()) return cached.keys;

    let response;
    try {
        response = await fetchImpl(`https://${domain}/cdn-cgi/access/certs`, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(10000),
        });
    } catch {
        throw new AppError(t(lang, 'auth.cloudflare_unavailable'), { status: 503 });
    }
    if (!response.ok) {
        throw new AppError(t(lang, 'auth.cloudflare_unavailable'), { status: 503 });
    }

    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new AppError(t(lang, 'auth.cloudflare_unavailable'), { status: 503 });
    }
    const keys = Array.isArray(payload?.keys)
        ? payload.keys
        : Array.isArray(payload)
          ? payload
          : [];
    if (!keys.length) {
        throw new AppError(t(lang, 'auth.cloudflare_unavailable'), { status: 503 });
    }
    cloudflareKeyCache.set(domain, { keys, expiresAt: Date.now() + 60 * 60 * 1000 });
    return keys;
}

function decodeJwtPart(part) {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

function publicKeyFromJwk(entry) {
    if (!entry || typeof entry !== 'object') return null;
    if (entry.kty) {
        const key = { kty: entry.kty };
        for (const field of ['n', 'e', 'crv', 'x', 'y']) {
            if (entry[field] !== undefined) key[field] = entry[field];
        }
        return crypto.createPublicKey({ key, format: 'jwk' });
    }
    if (Array.isArray(entry.x5c) && entry.x5c[0]) {
        return new crypto.X509Certificate(Buffer.from(entry.x5c[0], 'base64')).publicKey;
    }
    return null;
}

export async function verifyCloudflareAccessToken(
    token,
    { teamDomain, aud, fetchImpl = globalThis.fetch, now = Date.now(), lang = 'en' } = {},
) {
    if (!token || !teamDomain || !aud) return null;
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, signaturePart] = parts;

    let header;
    let payload;
    try {
        header = decodeJwtPart(headerPart);
        payload = decodeJwtPart(payloadPart);
    } catch {
        return null;
    }
    if (header?.alg !== 'RS256') return null;

    const keys = await fetchCloudflareAccessKeys(teamDomain, fetchImpl, lang);
    const candidates = header.kid ? keys.filter((key) => key.kid === header.kid) : keys;
    const signed = Buffer.from(`${headerPart}.${payloadPart}`);
    const signature = Buffer.from(signaturePart, 'base64url');

    let verified = false;
    for (const entry of candidates) {
        let key;
        try {
            key = publicKeyFromJwk(entry);
        } catch {
            continue;
        }
        if (!key) continue;
        try {
            if (crypto.verify('RSA-SHA256', signed, key, signature)) {
                verified = true;
                break;
            }
        } catch {
            // Try the next key.
        }
    }
    if (!verified) return null;

    const domain = String(teamDomain)
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/\/+$/, '');
    if (String(payload.iss ?? '').replace(/\/+$/, '') !== `https://${domain}`) return null;
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(aud)) return null;

    const nowSeconds = Math.floor(now / 1000);
    if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) <= nowSeconds) return null;
    if (payload.nbf !== undefined && Number(payload.nbf) > nowSeconds + 60) return null;
    if (typeof payload.email !== 'string' || !payload.email.trim()) return null;
    return payload;
}

function requestHeader(req, name) {
    if (typeof req?.get === 'function') return req.get(name);
    return req?.headers?.[name.toLowerCase()] ?? null;
}

export function createCloudflareAccessProvider({ db, config, fetchImpl = globalThis.fetch }) {
    const authConfig = config?.auth || {};
    const cloudflare = authConfig.cloudflare || {};

    const payload = (req) => {
        const user = publicUser(req.user);
        return {
            mode: 'cloudflare_access',
            authenticated: Boolean(user),
            user,
            registrationEnabled: false,
            registrationAvailable: false,
            bootstrapRequired: false,
            canManageUsers: false,
        };
    };

    return {
        id: 'cloudflare_access',
        protectsApi: true,
        async authenticate(req) {
            let email = null;
            if (cloudflare.teamDomain && cloudflare.aud) {
                const token = requestHeader(req, 'Cf-Access-Jwt-Assertion');
                if (!token) return { user: null, sessionTokenHash: null };
                const tokenPayload = await verifyCloudflareAccessToken(token, {
                    teamDomain: cloudflare.teamDomain,
                    aud: cloudflare.aud,
                    fetchImpl,
                    lang: req?.lang || 'en',
                });
                if (!tokenPayload) return { user: null, sessionTokenHash: null };
                email = tokenPayload.email;
            } else {
                email = requestHeader(req, 'Cf-Access-Authenticated-User-Email');
            }

            const normalized = normalizeEmail(email);
            if (!isValidEmail(normalized)) return { user: null, sessionTokenHash: null };

            let user = db.getUserByEmail(normalized);
            if (!user) {
                const first = db.countUsers() === 0;
                try {
                    user = db.createUser({
                        email: normalized,
                        displayName: normalized.split('@')[0],
                        passwordHash: null,
                        role: first ? 'owner' : 'member',
                    });
                    if (first) db.claimLegacyGames(user.id);
                } catch (error) {
                    user = db.getUserByEmail(normalized);
                    if (!user) throw error;
                }
            }
            return { user, sessionTokenHash: null };
        },
        mountRoutes(app) {
            app.get('/api/auth/me', (req, res) => {
                res.json(payload(req));
            });
            for (const pathname of ['/api/auth/login', '/api/auth/register']) {
                app.post(pathname, (req, res) => {
                    throw new AppError(t(req.lang, 'auth.password_only'), { status: 403 });
                });
            }
            app.post('/api/auth/logout', (_req, res) => {
                res.status(204).end();
            });
        },
    };
}
