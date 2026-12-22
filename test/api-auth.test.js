import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { clearCloudflareAccessKeyCache } from '../server/auth.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

async function startTestAuthApp({ env = {}, remoteFetch } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-auth-test-'));
    const config = loadConfig({
        ...process.env,
        DB_DATABASE: path.join(dir, 'test.sqlite'),
        CHESS_ANALYSIS_DEPTH: '8',
        LLM_BASE_URL: '',
        LLM_API_KEY: '',
        LLM_MODEL: 'fast',
        LLM_VISION_MODEL: 'vision',
        AUTH_MODE: 'none',
        AUTH_REGISTRATION_ENABLED: '',
        AUTH_SESSION_DAYS: '',
        AUTH_COOKIE_SECURE: '',
        CLOUDFLARE_ACCESS_TEAM_DOMAIN: '',
        CLOUDFLARE_ACCESS_AUD: '',
        ...env,
    });

    const { app, db } = createApp({
        config,
        fetch: remoteFetch,
        seedCatalog: false,
    });
    const server = await new Promise((resolve) => {
        const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const close = async () => {
        await new Promise((resolve) => server.close(resolve));
        db.close();
        fs.rmSync(dir, { recursive: true, force: true });
    };

    const request = async (
        pathname,
        { method = 'GET', body, cookie, headers: extraHeaders = {} } = {},
    ) => {
        const headers = { Accept: 'application/json', ...extraHeaders };
        if (cookie) headers.Cookie = cookie;
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const response = await fetch(`${baseUrl}${pathname}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const setCookie = response.headers.get('set-cookie');
        const cookieValue = setCookie ? setCookie.split(';')[0] : null;
        if (response.status === 204) {
            return { status: response.status, data: null, setCookie, cookie: cookieValue };
        }
        const text = await response.text();
        let data = text;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            // Keep text body.
        }
        return { status: response.status, data, setCookie, cookie: cookieValue };
    };

    return { baseUrl, request, close, db, config };
}

function gamePayload(title = 'Test game') {
    return {
        title,
        source: 'manual',
        initial_fen: START_FEN,
        orientation: 'white',
        mode: 'study',
        engine_level: 5,
    };
}

test('auth none mode keeps shared unauthenticated access', async (t) => {
    const ctx = await startTestAuthApp();
    t.after(() => ctx.close());

    const me = await ctx.request('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.data.mode, 'none');
    assert.equal(me.data.authenticated, true);
    assert.equal(me.data.user, null);
    assert.equal(me.data.canManageUsers, false);

    const created = await ctx.request('/api/games', { method: 'POST', body: gamePayload() });
    assert.equal(created.status, 201);
    assert.equal((await ctx.request('/api/games')).data.length, 1);
});

test('password mode bootstraps an owner, claims legacy games and isolates users', async (t) => {
    const ctx = await startTestAuthApp({
        env: { AUTH_MODE: 'password', AUTH_REGISTRATION_ENABLED: 'false' },
    });
    t.after(() => ctx.close());

    const legacy = ctx.db.createGame({
        title: 'Legacy game',
        initial_fen: START_FEN,
        fen: START_FEN,
    });

    assert.equal((await ctx.request('/api/games')).status, 401);
    const unauthMe = await ctx.request('/api/auth/me');
    assert.equal(unauthMe.status, 200);
    assert.deepEqual(
        {
            mode: unauthMe.data.mode,
            authenticated: unauthMe.data.authenticated,
            registrationAvailable: unauthMe.data.registrationAvailable,
            bootstrapRequired: unauthMe.data.bootstrapRequired,
        },
        {
            mode: 'password',
            authenticated: false,
            registrationAvailable: true,
            bootstrapRequired: true,
        },
    );
    assert.equal(
        (await ctx.request('/api/games', { method: 'POST', body: gamePayload() })).status,
        401,
    );

    for (const [body, field] of [
        [{ email: 'bad', password: 'longenough', name: 'Alice' }, 'email'],
        [{ email: 'alice@example.com', password: 'short', name: 'Alice' }, 'password'],
        [{ email: 'alice@example.com', password: 'longenough', name: 'x'.repeat(81) }, 'name'],
    ]) {
        const invalid = await ctx.request('/api/auth/register', { method: 'POST', body });
        assert.equal(invalid.status, 422);
        assert.ok(Array.isArray(invalid.data.errors?.[field]));
    }

    const registered = await ctx.request('/api/auth/register', {
        method: 'POST',
        body: { name: 'Alice', email: 'Alice@Example.com', password: 'password123' },
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.data.authenticated, true);
    assert.equal(registered.data.user.email, 'alice@example.com');
    assert.equal(registered.data.user.display_name, 'Alice');
    assert.equal(registered.data.user.role, 'owner');
    assert.equal(registered.data.canManageUsers, true);
    assert.equal(registered.data.registrationEnabled, false);
    assert.equal(registered.data.registrationAvailable, false);
    assert.equal(registered.data.bootstrapRequired, false);
    assert.equal('password_hash' in registered.data.user, false);
    assert.ok(registered.cookie);
    assert.match(registered.setCookie, /HttpOnly/);
    assert.match(registered.setCookie, /SameSite=Lax/);

    const ownerCookie = registered.cookie;
    const claimed = await ctx.request('/api/games', { cookie: ownerCookie });
    assert.equal(claimed.status, 200);
    assert.equal(claimed.data.length, 1);
    assert.equal(claimed.data[0].id, legacy.id);

    const secondRegister = await ctx.request('/api/auth/register', {
        method: 'POST',
        body: { name: 'Bob', email: 'bob@example.com', password: 'password456' },
    });
    assert.equal(secondRegister.status, 403);

    const logout = await ctx.request('/api/auth/logout', {
        method: 'POST',
        cookie: ownerCookie,
    });
    assert.equal(logout.status, 204);
    assert.match(logout.setCookie, /Max-Age=0/);
    assert.equal((await ctx.request('/api/games', { cookie: ownerCookie })).status, 401);

    const wrongLogin = await ctx.request('/api/auth/login', {
        method: 'POST',
        body: { email: 'alice@example.com', password: 'wrong-password' },
    });
    assert.equal(wrongLogin.status, 401);
    const login = await ctx.request('/api/auth/login', {
        method: 'POST',
        body: { email: 'ALICE@example.com', password: 'password123' },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.email, 'alice@example.com');

    const ownerGame = await ctx.request('/api/games', {
        method: 'POST',
        body: gamePayload('Owner game'),
        cookie: login.cookie,
    });
    assert.equal(ownerGame.status, 201);

    const createBob = await ctx.request('/api/users', {
        method: 'POST',
        body: { name: 'Bob', email: 'bob@example.com', password: 'password456' },
        cookie: login.cookie,
    });
    assert.equal(createBob.status, 201);
    assert.equal(createBob.data.role, 'member');
    assert.equal((await ctx.request('/api/users', { cookie: login.cookie })).data.length, 2);
    const duplicate = await ctx.request('/api/users', {
        method: 'POST',
        body: { name: 'Bob 2', email: 'bob@example.com', password: 'password456' },
        cookie: login.cookie,
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.data.errors.email[0], 'An account with that email already exists.');

    const bobLogin = await ctx.request('/api/auth/login', {
        method: 'POST',
        body: { email: 'bob@example.com', password: 'password456' },
    });
    assert.equal(bobLogin.status, 200);
    let bobCookie = bobLogin.cookie;
    assert.deepEqual((await ctx.request('/api/games', { cookie: bobCookie })).data, []);
    assert.equal(
        (await ctx.request(`/api/games/${ownerGame.data.id}`, { cookie: bobCookie })).status,
        404,
    );
    assert.equal(
        (
            await ctx.request(`/api/games/${ownerGame.data.id}`, {
                method: 'PATCH',
                body: { title: 'Hacked' },
                cookie: bobCookie,
            })
        ).status,
        404,
    );
    assert.equal(
        (
            await ctx.request(`/api/games/${ownerGame.data.id}/chat`, {
                method: 'POST',
                body: { message: 'hi', fen: START_FEN },
                cookie: bobCookie,
            })
        ).status,
        404,
    );
    assert.equal(
        (await ctx.request(`/api/games/${ownerGame.data.id}/analysis`, { cookie: bobCookie }))
            .status,
        404,
    );
    assert.equal(
        (
            await ctx.request(`/api/games/${ownerGame.data.id}/analysis`, {
                method: 'POST',
                body: {},
                cookie: bobCookie,
            })
        ).status,
        404,
    );
    assert.equal(
        (
            await ctx.request(`/api/games/${ownerGame.data.id}/analysis/progress`, {
                cookie: bobCookie,
            })
        ).status,
        404,
    );
    assert.equal(
        (await ctx.request(`/api/games/${ownerGame.data.id}`, { method: 'DELETE', cookie: bobCookie }))
            .status,
        404,
    );

    const bobGame = await ctx.request('/api/games', {
        method: 'POST',
        body: gamePayload('Bob game'),
        cookie: bobCookie,
    });
    assert.equal(bobGame.status, 201);
    assert.equal((await ctx.request('/api/games', { cookie: bobCookie })).data.length, 1);
    assert.equal((await ctx.request('/api/games', { cookie: login.cookie })).data.length, 2);

    assert.equal((await ctx.request('/api/users', { cookie: bobCookie })).status, 403);
    assert.equal(
        (
            await ctx.request('/api/users', {
                method: 'POST',
                body: { name: 'Eve', email: 'eve@example.com', password: 'password789' },
                cookie: bobCookie,
            })
        ).status,
        403,
    );
    assert.equal(
        (
            await ctx.request(`/api/users/${registered.data.user.id}`, {
                method: 'DELETE',
                cookie: login.cookie,
            })
        ).status,
        422,
    );

    const shortReset = await ctx.request(`/api/users/${createBob.data.id}/password`, {
        method: 'PATCH',
        body: { password: 'short' },
        cookie: login.cookie,
    });
    assert.equal(shortReset.status, 422);
    assert.ok(Array.isArray(shortReset.data.errors.password));
    const resetBob = await ctx.request(`/api/users/${createBob.data.id}/password`, {
        method: 'PATCH',
        body: { password: 'newpassword456' },
        cookie: login.cookie,
    });
    assert.equal(resetBob.status, 200);
    assert.deepEqual(resetBob.data, { ok: true });
    assert.equal((await ctx.request('/api/games', { cookie: bobCookie })).status, 401);
    assert.equal(
        (
            await ctx.request('/api/auth/login', {
                method: 'POST',
                body: { email: 'bob@example.com', password: 'password456' },
            })
        ).status,
        401,
    );
    const bobRelogin = await ctx.request('/api/auth/login', {
        method: 'POST',
        body: { email: 'bob@example.com', password: 'newpassword456' },
    });
    assert.equal(bobRelogin.status, 200);
    bobCookie = bobRelogin.cookie;
    assert.equal((await ctx.request('/api/games', { cookie: bobCookie })).data.length, 1);

    assert.equal(
        (
            await ctx.request(`/api/users/${createBob.data.id}`, {
                method: 'DELETE',
                cookie: login.cookie,
            })
        ).status,
        204,
    );
    assert.equal((await ctx.request('/api/games', { cookie: bobCookie })).status, 401);
    assert.equal((await ctx.request('/api/users', { cookie: login.cookie })).data.length, 1);
});

test('password mode persists settings per user in the backend', async (t) => {
    const ctx = await startTestAuthApp({
        env: { AUTH_MODE: 'password', AUTH_REGISTRATION_ENABLED: 'true' },
    });
    t.after(() => ctx.close());

    const alice = await ctx.request('/api/auth/register', {
        method: 'POST',
        body: { name: 'Alice', email: 'alice@example.com', password: 'password123' },
    });
    assert.equal(alice.status, 201);
    assert.deepEqual((await ctx.request('/api/settings', { cookie: alice.cookie })).data, {
        settings: null,
    });
    assert.equal(
        (
            await ctx.request('/api/settings', {
                method: 'PUT',
                body: [],
                cookie: alice.cookie,
            })
        ).status,
        422,
    );
    assert.equal(
        (
            await ctx.request('/api/settings', {
                method: 'PUT',
                body: { theme: 'blue', defaultEngineLevel: 99 },
                cookie: alice.cookie,
            })
        ).status,
        422,
    );
    assert.equal(
        (
            await ctx.request('/api/settings', {
                method: 'PUT',
                body: { soundEnabled: 'yes' },
                cookie: alice.cookie,
            })
        ).status,
        422,
    );

    const saved = await ctx.request('/api/settings', {
        method: 'PUT',
        body: {
            theme: 'light',
            design: 'nordic',
            language: 'es',
            defaultEngineLevel: '12',
            quickMode: 'study',
            quickColor: 'black',
            explainMoves: true,
            soundEnabled: false,
            playerName: '  Alice  ',
            linkBoardToTheme: true,
            boardTheme: 'slate',
            pieceSet: 'merida',
            unknownField: 'ignored',
        },
        cookie: alice.cookie,
    });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.data.settings, {
        theme: 'light',
        design: 'nordic',
        language: 'es',
        defaultEngineLevel: 12,
        quickMode: 'study',
        quickColor: 'black',
        explainMoves: true,
        soundEnabled: false,
        playerName: 'Alice',
        linkBoardToTheme: true,
        boardTheme: 'slate',
        pieceSet: 'merida',
    });
    assert.deepEqual((await ctx.request('/api/settings', { cookie: alice.cookie })).data.settings, {
        theme: 'light',
        design: 'nordic',
        language: 'es',
        defaultEngineLevel: 12,
        quickMode: 'study',
        quickColor: 'black',
        explainMoves: true,
        soundEnabled: false,
        playerName: 'Alice',
        linkBoardToTheme: true,
        boardTheme: 'slate',
        pieceSet: 'merida',
    });

    const bob = await ctx.request('/api/auth/register', {
        method: 'POST',
        body: { name: 'Bob', email: 'bob@example.com', password: 'password456' },
    });
    assert.equal(bob.status, 201);
    assert.deepEqual((await ctx.request('/api/settings', { cookie: bob.cookie })).data, {
        settings: null,
    });
    await ctx.request('/api/settings', {
        method: 'PUT',
        body: { theme: 'dark', language: 'en' },
        cookie: bob.cookie,
    });
    assert.equal(
        (await ctx.request('/api/settings', { cookie: alice.cookie })).data.settings.theme,
        'light',
    );
    assert.equal(
        (await ctx.request('/api/settings', { cookie: bob.cookie })).data.settings.theme,
        'dark',
    );
    assert.equal((await ctx.request('/api/settings')).status, 401);
});

test('password mode allows public registration when enabled', async (t) => {
    const ctx = await startTestAuthApp({
        env: { AUTH_MODE: 'password', AUTH_REGISTRATION_ENABLED: 'true' },
    });
    t.after(() => ctx.close());

    const first = await ctx.request('/api/auth/register', {
        method: 'POST',
        body: { name: 'Owner', email: 'owner@example.com', password: 'password123' },
    });
    assert.equal(first.status, 201);
    assert.equal(first.data.user.role, 'owner');
    assert.equal(first.data.registrationEnabled, true);

    const second = await ctx.request('/api/auth/register', {
        method: 'POST',
        body: { email: 'member@example.com', password: 'password456' },
    });
    assert.equal(second.status, 201);
    assert.equal(second.data.user.role, 'member');
    assert.equal(second.data.user.display_name, 'member');
    assert.ok(second.cookie);
});

test('cloudflare_access mode identifies users by email header and isolates games', async (t) => {
    const ctx = await startTestAuthApp({
        env: { AUTH_MODE: 'cloudflare_access' },
    });
    t.after(() => ctx.close());

    const legacy = ctx.db.createGame({
        title: 'Legacy',
        initial_fen: START_FEN,
        fen: START_FEN,
    });

    const unauthMe = await ctx.request('/api/auth/me');
    assert.equal(unauthMe.status, 200);
    assert.equal(unauthMe.data.mode, 'cloudflare_access');
    assert.equal(unauthMe.data.authenticated, false);
    assert.equal((await ctx.request('/api/games')).status, 401);
    assert.equal(
        (
            await ctx.request('/api/auth/login', {
                method: 'POST',
                body: { email: 'alice@example.com', password: 'password123' },
            })
        ).status,
        403,
    );

    const aliceHeaders = { 'Cf-Access-Authenticated-User-Email': 'Alice@Example.com' };
    const aliceMe = await ctx.request('/api/auth/me', { headers: aliceHeaders });
    assert.equal(aliceMe.status, 200);
    assert.equal(aliceMe.data.authenticated, true);
    assert.equal(aliceMe.data.user.email, 'alice@example.com');
    assert.equal(aliceMe.data.user.display_name, 'alice');
    assert.equal(aliceMe.data.user.role, 'owner');
    assert.equal(aliceMe.data.canManageUsers, false);

    const aliceGames = await ctx.request('/api/games', { headers: aliceHeaders });
    assert.equal(aliceGames.status, 200);
    assert.equal(aliceGames.data.length, 1);
    assert.equal(aliceGames.data[0].id, legacy.id);
    const aliceCreated = await ctx.request('/api/games', {
        method: 'POST',
        body: gamePayload('Alice game'),
        headers: aliceHeaders,
    });
    assert.equal(aliceCreated.status, 201);

    const bobHeaders = { 'Cf-Access-Authenticated-User-Email': 'bob@example.com' };
    assert.deepEqual((await ctx.request('/api/games', { headers: bobHeaders })).data, []);
    assert.equal(
        (await ctx.request(`/api/games/${aliceCreated.data.id}`, { headers: bobHeaders })).status,
        404,
    );
    const bobMe = await ctx.request('/api/auth/me', { headers: bobHeaders });
    assert.equal(bobMe.data.user.role, 'member');
    assert.equal((await ctx.request('/api/users', { headers: aliceHeaders })).status, 403);

    assert.equal(
        (
            await ctx.request('/api/games', {
                headers: { 'Cf-Access-Authenticated-User-Email': 'not-an-email' },
            })
        ).status,
        401,
    );
});

test('cloudflare_access mode verifies Cf-Access-Jwt-Assertion when configured', async (t) => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
    });
    const jwk = {
        ...publicKey.export({ format: 'jwk' }),
        kid: 'key-1',
        alg: 'RS256',
        use: 'sig',
    };
    const teamDomain = `team-${crypto.randomBytes(4).toString('hex')}.cloudflareaccess.com`;
    const aud = 'aud-api-test';
    clearCloudflareAccessKeyCache();
    t.after(() => clearCloudflareAccessKeyCache());

    const certCalls = [];
    const remoteFetch = async (url) => {
        certCalls.push(String(url));
        return new Response(JSON.stringify({ keys: [jwk] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    };

    const ctx = await startTestAuthApp({
        env: {
            AUTH_MODE: 'cloudflare_access',
            CLOUDFLARE_ACCESS_TEAM_DOMAIN: `https://${teamDomain}/`,
            CLOUDFLARE_ACCESS_AUD: aud,
        },
        remoteFetch,
    });
    t.after(() => ctx.close());

    const makeToken = (overrides = {}) => {
        const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'key-1' })).toString(
            'base64url',
        );
        const payload = Buffer.from(
            JSON.stringify({
                iss: `https://${teamDomain}`,
                aud: [aud],
                email: 'carol@example.com',
                exp: Math.floor(Date.now() / 1000) + 300,
                ...overrides,
            }),
        ).toString('base64url');
        const signature = crypto
            .sign('RSA-SHA256', Buffer.from(`${header}.${payload}`), privateKey)
            .toString('base64url');
        return `${header}.${payload}.${signature}`;
    };

    assert.equal((await ctx.request('/api/games')).status, 401);
    assert.equal(
        (
            await ctx.request('/api/games', {
                headers: { 'Cf-Access-Authenticated-User-Email': 'header-only@example.com' },
            })
        ).status,
        401,
    );

    const token = makeToken();
    const headers = {
        'Cf-Access-Jwt-Assertion': token,
        'Cf-Access-Authenticated-User-Email': 'spoofed@example.com',
    };
    const me = await ctx.request('/api/auth/me', { headers });
    assert.equal(me.status, 200);
    assert.equal(me.data.authenticated, true);
    assert.equal(me.data.user.email, 'carol@example.com');
    assert.equal(me.data.user.role, 'owner');
    assert.equal((await ctx.request('/api/games', { headers })).status, 200);
    assert.equal(certCalls.length, 1);
    assert.equal(certCalls[0], `https://${teamDomain}/cdn-cgi/access/certs`);

    for (const badHeaders of [
        { 'Cf-Access-Jwt-Assertion': 'not-a-jwt' },
        { 'Cf-Access-Jwt-Assertion': makeToken({ exp: Math.floor(Date.now() / 1000) - 10 }) },
        { 'Cf-Access-Jwt-Assertion': makeToken({ aud: ['wrong-aud'] }) },
    ]) {
        const response = await ctx.request('/api/games', { headers: badHeaders });
        assert.equal(response.status, 401);
    }
});
