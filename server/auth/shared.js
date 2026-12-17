import crypto from 'node:crypto';

export const SESSION_COOKIE = 'chess_tutor_session';

export function normalizeEmail(value) {
    return String(value ?? '').trim().toLowerCase();
}

export function isValidEmail(email) {
    return (
        typeof email === 'string' &&
        email.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    );
}

export function hashSessionToken(token) {
    return crypto.createHash('sha256').update(String(token ?? '')).digest('hex');
}

export function createSessionToken() {
    return crypto.randomBytes(32).toString('base64url');
}

export function publicUser(user) {
    if (!user) return null;
    return {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        role: user.role,
    };
}

export function parseCookieHeader(header, name = SESSION_COOKIE) {
    for (const part of String(header ?? '').split(';')) {
        const index = part.indexOf('=');
        if (index === -1) continue;
        if (part.slice(0, index).trim() !== name) continue;
        const value = part.slice(index + 1).trim();
        try {
            return decodeURIComponent(value);
        } catch {
            return value;
        }
    }
    return null;
}

export function isSecureCookie(req, authConfig = {}) {
    const setting = String(authConfig.cookieSecure ?? 'auto').toLowerCase();
    if (setting === 'true') return true;
    if (setting === 'false') return false;
    if (req?.secure) return true;
    const header = (name) =>
        typeof req?.get === 'function' ? req.get(name) : req?.headers?.[name.toLowerCase()];
    const proto = String(header('x-forwarded-proto') ?? '')
        .split(',')[0]
        .trim()
        .toLowerCase();
    if (proto === 'https') return true;
    return /"scheme"\s*:\s*"https"/i.test(String(header('cf-visitor') ?? ''));
}

export function buildSessionCookie(req, token, maxAgeSeconds, authConfig = {}) {
    const parts = [
        `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${maxAgeSeconds}`,
    ];
    if (isSecureCookie(req, authConfig)) parts.push('Secure');
    return parts.join('; ');
}

export function buildClearSessionCookie(req, authConfig = {}) {
    const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
    if (isSecureCookie(req, authConfig)) parts.push('Secure');
    return parts.join('; ');
}
