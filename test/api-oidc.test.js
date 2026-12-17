import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { clearJwksCache, clearOidcDiscoveryCache } from '../server/auth.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ISSUER = 'https://idp.example.test';
const CLIENT_ID = 'chess-client';
const REDIRECT_URI = 'https://app.example.test/chess/api/auth/oidc/callback';

function signJwt(payload, privateKey) {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'key-1' })).toString(
        'base64url',
    );
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = crypto
        .sign('RSA-SHA256', Buffer.from(`${header}.${body}`), privateKey)
        .toString('base64url');
    return `${header}.${body}.${signature}`;
}

async function startOidcTestApp({ fetchImpl, env = {} }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-oidc-test-'));
    const config = loadConfig({
        ...process.env,
        DB_DATABASE: path.join(dir, 'test.sqlite'),
        CHESS_ANALYSIS_DEPTH: '8',
        LLM_BASE_URL: '',
        LLM_API_KEY: '',
        AUTH_MODE: 'oidc',
        OIDC_ISSUER_URL: ISSUER,
        OIDC_CLIENT_ID: CLIENT_ID,
        OIDC_CLIENT_SECRET: 'client-secret',
        OIDC_REDIRECT_URI: REDIRECT_URI,
        OIDC_PROVIDER_NAME: 'Test IdP',
        ...env,
    });
    const { app, db } = createApp({ config, fetch: fetchImpl, seedCatalog: false });
    const server = await new Promise((resolve) => {
        const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const close = async () => {
        await new Promise((resolve) => server.close(resolve));
        db.close();
        fs.rmSync(dir, { recursive: true, force: true });
    };
    const request = async (pathname, { headers = {} } = {}) => {
        const response = await fetch(`${baseUrl}${pathname}`, {
            headers: { Accept: 'application/json', ...headers },
            redirect: 'manual',
        });
        const cookies = response.headers.getSetCookie?.() || [];
        const text = await response.text();
        let data = text;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            // Keep text.
        }
        return {
            status: response.status,
            location: response.headers.get('location'),
            setCookies: cookies,
            data,
        };
    };
    const post = async (pathname, { body, headers = {} } = {}) => {
        const requestHeaders = { Accept: 'application/json', ...headers };
        if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
        const response = await fetch(`${baseUrl}${pathname}`, {
            method: 'POST',
            headers: requestHeaders,
            body: body !== undefined ? JSON.stringify(body) : undefined,
            redirect: 'manual',
        });
        const cookies = response.headers.getSetCookie?.() || [];
        const text = await response.text();
        let data = text;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            // Keep text.
        }
        return { status: response.status, setCookies: cookies, data };
    };
    return { baseUrl, request, post, close, db };
}

function cookiePair(setCookies, name) {
    for (const header of setCookies) {
        const match = header.match(new RegExp(`^${name}=([^;]*)`));
        if (match) return `${name}=${match[1]}`;
    }
    return '';
}

function makeIdp(t) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = {
        ...publicKey.export({ format: 'jwk' }),
        kid: 'key-1',
        alg: 'RS256',
        use: 'sig',
    };
    const state = { tokenEmail: 'alice@example.com', includeEmailInIdToken: true, userinfoEmail: 'bob@example.com' };
    const calls = [];
    const fetchImpl = async (url, options = {}) => {
        const target = String(url);
        calls.push({ url: target, method: options.method || 'GET', body: options.body });
        if (target === `${ISSUER}/.well-known/openid-configuration`) {
            return new Response(
                JSON.stringify({
                    issuer: ISSUER,
                    authorization_endpoint: `${ISSUER}/authorize`,
                    token_endpoint: `${ISSUER}/token`,
                    jwks_uri: `${ISSUER}/jwks`,
                    userinfo_endpoint: `${ISSUER}/userinfo`,
                }),
                { status: 200, headers: { 'content-type': 'application/json' } },
            );
        }
        if (target === `${ISSUER}/jwks`) {
            return new Response(JSON.stringify({ keys: [jwk] }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
            });
        }
        if (target === `${ISSUER}/token`) {
            return new Response(
                JSON.stringify({
                    id_token: state.idToken,
                    access_token: 'access-token',
                    token_type: 'Bearer',
                }),
                { status: 200, headers: { 'content-type': 'application/json' } },
            );
        }
        if (target === `${ISSUER}/userinfo`) {
            assert.equal(options.headers.Authorization, 'Bearer access-token');
            return new Response(JSON.stringify({ email: state.userinfoEmail, name: 'Bob' }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
            });
        }
        return new Response('not found', { status: 404 });
    };
    const makeIdToken = (nonce, overrides = {}) => {
        const now = Math.floor(Date.now() / 1000);
        const payload = {
            iss: ISSUER,
            aud: CLIENT_ID,
            sub: 'user-1',
            name: 'Alice',
            exp: now + 300,
            iat: now,
            nonce,
            ...overrides,
        };
        if (state.includeEmailInIdToken && payload.email === undefined) {
            payload.email = state.tokenEmail;
        }
        if (payload.email === null) delete payload.email;
        return signJwt(payload, privateKey);
    };
    t.after(() => {
        clearOidcDiscoveryCache();
        clearJwksCache();
    });
    return { fetchImpl, calls, state, makeIdToken };
}

async function beginLogin(ctx) {
    const login = await ctx.request('/api/auth/oidc/login');
    assert.equal(login.status, 302);
    const url = new URL(login.location);
    const stateCookie = cookiePair(login.setCookies, 'chess_tutor_oidc_state');
    assert.ok(stateCookie);
    return { login, url, stateCookie };
}

test('OIDC mode builds authorization redirect with PKCE/state/nonce and completes login', async (t) => {
    const idp = makeIdp(t);
    const ctx = await startOidcTestApp({ fetchImpl: idp.fetchImpl });
    t.after(() => ctx.close());
    const legacy = ctx.db.createGame({ title: 'Legacy', initial_fen: START_FEN, fen: START_FEN });

    const initialMe = await ctx.request('/api/auth/me');
    assert.equal(initialMe.status, 200);
    assert.equal(initialMe.data.mode, 'oidc');
    assert.equal(initialMe.data.authenticated, false);
    assert.equal(initialMe.data.providerName, 'Test IdP');
    assert.equal((await ctx.request('/api/games')).status, 401);

    const { url, stateCookie } = await beginLogin(ctx);
    assert.equal(`${url.origin}${url.pathname}`, `${ISSUER}/authorize`);
    assert.equal(url.searchParams.get('client_id'), CLIENT_ID);
    assert.equal(url.searchParams.get('redirect_uri'), REDIRECT_URI);
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.equal(url.searchParams.get('scope'), 'openid email profile');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(url.searchParams.get('code_challenge'));
    const nonce = url.searchParams.get('nonce');
    const state = url.searchParams.get('state');
    assert.ok(nonce && state);

    idp.state.idToken = idp.makeIdToken(nonce);
    const callback = await ctx.request(
        `/api/auth/oidc/callback?state=${encodeURIComponent(state)}&code=code-123`,
        { headers: { Cookie: stateCookie } },
    );
    assert.equal(callback.status, 302);
    assert.equal(callback.location, 'https://app.example.test/chess/');
    const sessionCookie = cookiePair(callback.setCookies, 'chess_tutor_session');
    assert.ok(sessionCookie);
    assert.match(callback.setCookies.join('\n'), /chess_tutor_oidc_state=;.*Max-Age=0/);
    const tokenCall = idp.calls.find((call) => call.url === `${ISSUER}/token`);
    assert.ok(tokenCall);
    assert.match(tokenCall.body, /grant_type=authorization_code/);
    assert.match(tokenCall.body, /code=code-123/);
    assert.match(tokenCall.body, /client_secret=client-secret/);
    assert.match(tokenCall.body, /code_verifier=/);

    const me = await ctx.request('/api/auth/me', { headers: { Cookie: sessionCookie } });
    assert.equal(me.data.authenticated, true);
    assert.equal(me.data.user.email, 'alice@example.com');
    assert.equal(me.data.user.display_name, 'Alice');
    assert.equal(me.data.user.role, 'owner');
    const games = await ctx.request('/api/games', { headers: { Cookie: sessionCookie } });
    assert.equal(games.status, 200);
    assert.equal(games.data.length, 1);
    assert.equal(games.data[0].id, legacy.id);

    const logout = await ctx.post('/api/auth/logout', { headers: { Cookie: sessionCookie } });
    assert.equal(logout.status, 204);
    assert.equal((await ctx.request('/api/games', { headers: { Cookie: sessionCookie } })).status, 401);
});

test('OIDC mode falls back to userinfo for email and supports multiple users', async (t) => {
    const idp = makeIdp(t);
    const ctx = await startOidcTestApp({ fetchImpl: idp.fetchImpl });
    t.after(() => ctx.close());

    idp.state.includeEmailInIdToken = false;
    idp.state.userinfoEmail = 'bob@example.com';
    let login = await beginLogin(ctx);
    idp.state.idToken = idp.makeIdToken(login.url.searchParams.get('nonce'), {
        name: 'Bob',
        email: null,
    });
    let callback = await ctx.request(
        `/api/auth/oidc/callback?state=${encodeURIComponent(login.url.searchParams.get('state'))}&code=code-bob`,
        { headers: { Cookie: login.stateCookie } },
    );
    assert.equal(callback.status, 302);
    const bobCookie = cookiePair(callback.setCookies, 'chess_tutor_session');
    assert.ok(bobCookie);
    const bobMe = await ctx.request('/api/auth/me', { headers: { Cookie: bobCookie } });
    assert.equal(bobMe.data.user.email, 'bob@example.com');
    assert.equal(bobMe.data.user.display_name, 'Bob');
    assert.equal(bobMe.data.user.role, 'owner');
    assert.ok(idp.calls.some((call) => call.url === `${ISSUER}/userinfo`));

    idp.state.includeEmailInIdToken = true;
    idp.state.tokenEmail = 'carol@example.com';
    login = await beginLogin(ctx);
    idp.state.idToken = idp.makeIdToken(login.url.searchParams.get('nonce'), {
        name: 'Carol',
        email: undefined,
    });
    callback = await ctx.request(
        `/api/auth/oidc/callback?state=${encodeURIComponent(login.url.searchParams.get('state'))}&code=code-carol`,
        { headers: { Cookie: login.stateCookie } },
    );
    assert.equal(callback.status, 302);
    const carolCookie = cookiePair(callback.setCookies, 'chess_tutor_session');
    const carolMe = await ctx.request('/api/auth/me', { headers: { Cookie: carolCookie } });
    assert.equal(carolMe.data.user.email, 'carol@example.com');
    assert.equal(carolMe.data.user.role, 'member');
    assert.deepEqual((await ctx.request('/api/games', { headers: { Cookie: carolCookie } })).data, []);
});

test('OIDC callback rejects invalid state, missing code, invalid token and misconfiguration', async (t) => {
    const idp = makeIdp(t);
    const ctx = await startOidcTestApp({ fetchImpl: idp.fetchImpl });
    t.after(() => ctx.close());

    const noState = await ctx.request('/api/auth/oidc/callback?code=abc');
    assert.equal(noState.status, 302);
    assert.equal(noState.location, 'https://app.example.test/chess/?auth_error=oidc');

    const { url, stateCookie } = await beginLogin(ctx);
    const wrongNonce = await ctx.request(
        `/api/auth/oidc/callback?state=${encodeURIComponent(url.searchParams.get('state'))}&code=abc`,
        { headers: { Cookie: stateCookie } },
    );
    assert.equal(wrongNonce.status, 302);
    assert.match(wrongNonce.location, /auth_error=oidc/);

    const second = await beginLogin(ctx);
    idp.state.idToken = idp.makeIdToken(second.url.searchParams.get('nonce'));
    const mismatchCookie = await ctx.request(
        `/api/auth/oidc/callback?state=${encodeURIComponent(second.url.searchParams.get('state'))}&code=abc`,
        { headers: { Cookie: 'chess_tutor_oidc_state=wrong' } },
    );
    assert.equal(mismatchCookie.status, 302);
    assert.match(mismatchCookie.location, /auth_error=oidc/);

    const third = await beginLogin(ctx);
    idp.state.idToken = idp.makeIdToken(third.url.searchParams.get('nonce'), { exp: 1 });
    const expired = await ctx.request(
        `/api/auth/oidc/callback?state=${encodeURIComponent(third.url.searchParams.get('state'))}&code=abc`,
        { headers: { Cookie: third.stateCookie } },
    );
    assert.equal(expired.status, 302);
    assert.match(expired.location, /auth_error=oidc/);

    assert.throws(() => {
        const config = loadConfig({ AUTH_MODE: 'oidc' });
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-oidc-bad-'));
        t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
        config.dbPath = path.join(dir, 'db.sqlite');
        createApp({ config, fetch: idp.fetchImpl, seedCatalog: false });
    }, /OIDC_ISSUER_URL is required/);
});
