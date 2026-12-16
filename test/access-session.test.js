import test from 'node:test';
import assert from 'node:assert/strict';
import { AccessSessionError, isAccessSessionResponse, renewSession } from '../resources/js/accessSession.js';

function fakeResponse({ status = 200, type = 'basic', headers = {}, ok } = {}) {
    return {
        status,
        type,
        ok: ok ?? (status >= 200 && status < 300),
        headers: new Headers(headers),
    };
}

test('detects Cloudflare Access redirects and challenge responses', () => {
    assert.equal(isAccessSessionResponse(fakeResponse({ status: 0, type: 'opaqueredirect', ok: false })), true);
    assert.equal(isAccessSessionResponse(fakeResponse({ status: 302, ok: false })), true);
    assert.equal(isAccessSessionResponse(fakeResponse({
        status: 200,
        headers: { 'content-type': 'text/html; charset=UTF-8' },
    })), true);
    assert.equal(isAccessSessionResponse(fakeResponse({
        status: 403,
        ok: false,
        headers: { 'content-type': 'text/html' },
    })), true);
    assert.equal(isAccessSessionResponse(fakeResponse({
        status: 401,
        ok: false,
        headers: { 'www-authenticate': 'Cloudflare-Access resource_metadata="..."' },
    })), true);
});

test('does not misclassify normal API responses as expired sessions', () => {
    assert.equal(isAccessSessionResponse(fakeResponse({
        status: 200,
        headers: { 'content-type': 'application/json' },
    })), false);
    assert.equal(isAccessSessionResponse(fakeResponse({ status: 204 })), false);
    assert.equal(isAccessSessionResponse(fakeResponse({
        status: 403,
        ok: false,
        headers: { 'content-type': 'application/json' },
    })), false);
    assert.equal(isAccessSessionResponse(fakeResponse({
        status: 500,
        ok: false,
        headers: { 'content-type': 'application/json' },
    })), false);
});

test('AccessSessionError keeps its identity and message', () => {
    const error = new AccessSessionError('session expired');
    assert.equal(error instanceof Error, true);
    assert.equal(error.name, 'AccessSessionError');
    assert.equal(error.message, 'session expired');
});

test('renewSession reloads the current page adding a reauth timestamp', (t) => {
    const previousWindow = globalThis.window;
    let replaced = null;
    globalThis.window = {
        location: {
            href: 'https://priv.arodu.dev/chess/games?filter=recent',
            replace(url) {
                replaced = url;
            },
        },
    };
    t.after(() => {
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
    });

    t.mock.method(Date, 'now', () => 1797456000000);
    renewSession();

    const url = new URL(replaced);
    assert.equal(url.origin + url.pathname, 'https://priv.arodu.dev/chess/games');
    assert.equal(url.searchParams.get('filter'), 'recent');
    assert.equal(url.searchParams.get('reauth'), '1797456000000');
});

test('renewSession is a no-op outside a browser', () => {
    const previousWindow = globalThis.window;
    delete globalThis.window;
    try {
        assert.doesNotThrow(() => renewSession());
    } finally {
        if (previousWindow !== undefined) globalThis.window = previousWindow;
    }
});
