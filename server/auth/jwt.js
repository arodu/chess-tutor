import crypto from 'node:crypto';
import { AppError } from '../errors.js';
import { t } from '../i18n.js';

const jwksCache = new Map();
const RSA_ALGORITHMS = {
    RS256: 'RSA-SHA256',
    RS384: 'RSA-SHA384',
    RS512: 'RSA-SHA512',
};

export function clearJwksCache() {
    jwksCache.clear();
}

export async function fetchJwks(jwksUri, fetchImpl = globalThis.fetch, lang = 'en') {
    const uri = String(jwksUri ?? '').trim();
    if (!uri) throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    const cached = jwksCache.get(uri);
    if (cached && cached.expiresAt > Date.now()) return cached.keys;

    let response;
    try {
        response = await fetchImpl(uri, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(10000),
        });
    } catch {
        throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    }
    if (!response.ok) {
        throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    }
    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    }
    const keys = Array.isArray(payload?.keys)
        ? payload.keys
        : Array.isArray(payload)
          ? payload
          : [];
    if (!keys.length) throw new AppError(t(lang, 'auth.oidc_unavailable'), { status: 503 });
    jwksCache.set(uri, { keys, expiresAt: Date.now() + 60 * 60 * 1000 });
    return keys;
}

function decodePart(part) {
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

export async function verifyJwt(
    token,
    {
        jwksUri,
        issuer,
        audience,
        nonce,
        fetchImpl = globalThis.fetch,
        lang = 'en',
        now = Date.now(),
    } = {},
) {
    if (!token || !jwksUri) return null;
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    const [headerPart, payloadPart, signaturePart] = parts;

    let header;
    let payload;
    try {
        header = decodePart(headerPart);
        payload = decodePart(payloadPart);
    } catch {
        return null;
    }
    const algorithm = RSA_ALGORITHMS[header?.alg];
    if (!algorithm) return null;

    const keys = await fetchJwks(jwksUri, fetchImpl, lang);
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
            if (crypto.verify(algorithm, signed, key, signature)) {
                verified = true;
                break;
            }
        } catch {
            // Try the next key.
        }
    }
    if (!verified) return null;

    if (
        issuer !== undefined &&
        String(payload.iss ?? '').replace(/\/+$/, '') !== String(issuer).replace(/\/+$/, '')
    ) {
        return null;
    }
    if (audience !== undefined) {
        const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
        if (!audiences.includes(audience)) return null;
    }
    const nowSeconds = Math.floor(now / 1000);
    if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) <= nowSeconds) return null;
    if (payload.nbf !== undefined && Number(payload.nbf) > nowSeconds + 60) return null;
    if (nonce !== undefined && payload.nonce !== nonce) return null;
    return payload;
}
