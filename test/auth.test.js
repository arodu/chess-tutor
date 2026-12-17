import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
    AuthManager,
    buildClearSessionCookie,
    buildSessionCookie,
    clearCloudflareAccessKeyCache,
    createSessionToken,
    hashPassword,
    hashSessionToken,
    isValidEmail,
    normalizeEmail,
    parseCookieHeader,
    publicUser,
    verifyCloudflareAccessToken,
    verifyPassword,
} from '../server/auth.js';
import { AppError } from '../server/errors.js';

function base64url(value) {
    return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
}

function signJwt(payload, privateKey, headerOverrides = {}) {
    const header = base64url({ alg: 'RS256', typ: 'JWT', kid: 'key-1', ...headerOverrides });
    const body = base64url(payload);
    const signature = crypto
        .sign('RSA-SHA256', Buffer.from(`${header}.${body}`), privateKey)
        .toString('base64url');
    return `${header}.${body}.${signature}`;
}

function makeCloudflareFixture(t) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
    });
    const jwk = {
        ...publicKey.export({ format: 'jwk' }),
        kid: 'key-1',
        alg: 'RS256',
        use: 'sig',
    };
    const calls = [];
    const fetchImpl = async (url, options) => {
        calls.push({ url: String(url), options });
        return new Response(JSON.stringify({ keys: [jwk] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    };
    const teamDomain = `team-${crypto.randomBytes(4).toString('hex')}.cloudflareaccess.com`;
    const aud = 'aud-test';
    const payload = (overrides = {}) => ({
        iss: `https://${teamDomain}`,
        aud: [aud],
        email: 'alice@example.com',
        exp: Math.floor(Date.now() / 1000) + 300,
        iat: Math.floor(Date.now() / 1000),
        ...overrides,
    });
    t.after(() => clearCloudflareAccessKeyCache());
    return { publicKey, privateKey, jwk, calls, fetchImpl, teamDomain, aud, payload };
}

test('email helpers and password hashing behave safely', () => {
    assert.equal(normalizeEmail('  Alice@Example.COM '), 'alice@example.com');
    assert.equal(isValidEmail('alice@example.com'), true);
    assert.equal(isValidEmail('alice@'), false);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail('a'.repeat(250) + '@example.com'), false);

    const hash = hashPassword('correct horse battery staple');
    assert.match(hash, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
    assert.equal(verifyPassword('correct horse battery staple', hash), true);
    assert.equal(verifyPassword('wrong password', hash), false);
    assert.equal(verifyPassword('anything', 'not-a-hash'), false);
    assert.equal(verifyPassword('anything', null), false);
});

test('session tokens, cookies and public user projections work', () => {
    const token = createSessionToken();
    assert.ok(token.length >= 40);
    assert.notEqual(token, createSessionToken());
    assert.match(hashSessionToken(token), /^[0-9a-f]{64}$/);
    assert.notEqual(hashSessionToken(token), token);

    assert.equal(
        parseCookieHeader(`foo=bar; chess_tutor_session=${encodeURIComponent('a b')}; x=1`),
        'a b',
    );
    assert.equal(parseCookieHeader('foo=bar'), null);
    assert.equal(parseCookieHeader(''), null);

    const plainReq = {
        headers: { cookie: '' },
        get: () => '',
    };
    const cookie = buildSessionCookie(plainReq, token, 3600, { cookieSecure: 'auto' });
    assert.match(cookie, new RegExp(`^chess_tutor_session=${encodeURIComponent(token)}`));
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    assert.match(cookie, /Max-Age=3600/);
    assert.doesNotMatch(cookie, /Secure/);

    const httpsReq = {
        headers: { 'x-forwarded-proto': 'https' },
        get: (name) => (name === 'x-forwarded-proto' ? 'https' : ''),
    };
    assert.match(buildSessionCookie(httpsReq, token, 3600, { cookieSecure: 'auto' }), /; Secure/);
    assert.match(buildSessionCookie(plainReq, token, 3600, { cookieSecure: 'true' }), /; Secure/);
    assert.doesNotMatch(buildSessionCookie(httpsReq, token, 3600, { cookieSecure: 'false' }), /; Secure/);
    assert.match(buildClearSessionCookie(httpsReq, { cookieSecure: 'auto' }), /Max-Age=0/);
    assert.match(buildClearSessionCookie(httpsReq, { cookieSecure: 'auto' }), /; Secure/);

    assert.deepEqual(
        publicUser({
            id: 4,
            email: 'a@b.com',
            display_name: 'Alice',
            role: 'owner',
            password_hash: 'secret',
        }),
        { id: 4, email: 'a@b.com', display_name: 'Alice', role: 'owner' },
    );
    assert.equal(publicUser(null), null);
});

test('verifyCloudflareAccessToken validates signature, issuer, audience, expiry and email', async (t) => {
    const fixture = makeCloudflareFixture(t);
    const validToken = signJwt(fixture.payload(), fixture.privateKey);
    const verified = await verifyCloudflareAccessToken(validToken, {
        teamDomain: `https://${fixture.teamDomain}/`,
        aud: fixture.aud,
        fetchImpl: fixture.fetchImpl,
    });
    assert.equal(verified.email, 'alice@example.com');
    assert.equal(fixture.calls.length, 1);
    assert.match(fixture.calls[0].url, new RegExp(`https://${fixture.teamDomain}/cdn-cgi/access/certs`));

    const cached = await verifyCloudflareAccessToken(
        signJwt(fixture.payload({ email: 'bob@example.com' }), fixture.privateKey),
        { teamDomain: fixture.teamDomain, aud: fixture.aud, fetchImpl: fixture.fetchImpl },
    );
    assert.equal(cached.email, 'bob@example.com');
    assert.equal(fixture.calls.length, 1);

    const invalidCases = [
        signJwt(fixture.payload({ aud: ['other-aud'] }), fixture.privateKey),
        signJwt(fixture.payload({ iss: 'https://other.cloudflareaccess.com' }), fixture.privateKey),
        signJwt(fixture.payload({ exp: Math.floor(Date.now() / 1000) - 10 }), fixture.privateKey),
        signJwt(fixture.payload({ nbf: Math.floor(Date.now() / 1000) + 600 }), fixture.privateKey),
        signJwt(fixture.payload({ email: '' }), fixture.privateKey),
        `${validToken.slice(0, -2)}xx`,
        'malformed-token',
        signJwt(fixture.payload(), fixture.privateKey, { alg: 'HS256' }),
    ];
    for (const token of invalidCases) {
        assert.equal(
            await verifyCloudflareAccessToken(token, {
                teamDomain: fixture.teamDomain,
                aud: fixture.aud,
                fetchImpl: fixture.fetchImpl,
            }),
            null,
        );
    }

    const signedByOtherKey = signJwt(
        fixture.payload(),
        crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey,
    );
    assert.equal(
        await verifyCloudflareAccessToken(signedByOtherKey, {
            teamDomain: fixture.teamDomain,
            aud: fixture.aud,
            fetchImpl: fixture.fetchImpl,
        }),
        null,
    );

    await assert.rejects(
        () =>
            verifyCloudflareAccessToken(validToken, {
                teamDomain: `${fixture.teamDomain}-offline`,
                aud: fixture.aud,
                fetchImpl: async () => {
                    throw new Error('certs unavailable');
                },
            }),
        (error) => error instanceof AppError && error.status === 503,
    );
    await assert.rejects(
        () =>
            verifyCloudflareAccessToken(validToken, {
                teamDomain: `${fixture.teamDomain}-bad`,
                aud: fixture.aud,
                fetchImpl: async () => new Response('nope', { status: 500 }),
            }),
        (error) => error instanceof AppError && error.status === 503,
    );
    assert.equal(
        await verifyCloudflareAccessToken('', {
            teamDomain: fixture.teamDomain,
            aud: fixture.aud,
            fetchImpl: fixture.fetchImpl,
        }),
        null,
    );
});

test('AuthManager rejects unknown auth modes and accepts custom providers', async () => {
    const db = { countUsers: () => 0, getUserByEmail: () => null, createUser: () => null };
    assert.throws(
        () =>
            new AuthManager({
                db,
                config: { auth: { mode: 'unsupported' } },
            }),
        /Unknown AUTH_MODE: unsupported/,
    );

    const received = [];
    const manager = new AuthManager({
        db,
        config: { auth: { mode: 'custom' } },
        providers: {
            custom: ({ db, config, fetchImpl }) => {
                received.push({ db, config, fetchImpl });
                return {
                    id: 'custom',
                    protectsApi: true,
                    async authenticate() {
                        return { user: { id: 9, email: 'custom@example.com' }, sessionTokenHash: null };
                    },
                    mountRoutes() {},
                };
            },
        },
    });
    assert.equal(manager.mode, 'custom');
    assert.equal(manager.protectsApi, true);
    assert.equal(received.length, 1);
    const result = await manager.authenticate({});
    assert.equal(result.user.email, 'custom@example.com');
});

test('AuthManager cloudflare mode prefers verified JWT email over the plain header', async (t) => {
    const fixture = makeCloudflareFixture(t);
    const usersByEmail = new Map();
    const db = {
        countUsers: () => usersByEmail.size,
        getUserByEmail: (email) => usersByEmail.get(email) || null,
        createUser: ({ email, displayName, role }) => {
            const user = {
                id: usersByEmail.size + 1,
                email,
                display_name: displayName,
                role,
            };
            usersByEmail.set(email, user);
            return user;
        },
        claimLegacyGames: () => 0,
    };
    const manager = new AuthManager({
        db,
        config: {
            auth: {
                mode: 'cloudflare_access',
                cloudflare: { teamDomain: fixture.teamDomain, aud: fixture.aud },
            },
        },
        fetchImpl: fixture.fetchImpl,
    });
    const token = signJwt(fixture.payload({ email: 'jwt@example.com' }), fixture.privateKey);
    const req = {
        lang: 'en',
        headers: { 'cf-access-authenticated-user-email': 'spoofed@example.com' },
        get: (name) => {
            if (name.toLowerCase() === 'cf-access-jwt-assertion') return token;
            if (name.toLowerCase() === 'cf-access-authenticated-user-email') return 'spoofed@example.com';
            return '';
        },
    };
    const result = await manager.authenticate(req);
    assert.equal(result.user.email, 'jwt@example.com');
    assert.equal(result.user.role, 'owner');

    const missingToken = await manager.authenticate({
        lang: 'en',
        headers: { 'cf-access-authenticated-user-email': 'spoofed@example.com' },
        get: () => '',
    });
    assert.equal(missingToken.user, null);
});
