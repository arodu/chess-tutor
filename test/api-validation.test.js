import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FEN_AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

async function startTestApp(overrides = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-api-validation-'));
    const config = loadConfig({
        ...process.env,
        DB_DATABASE: path.join(dir, 'test.sqlite'),
        CHESS_ANALYSIS_DEPTH: '8',
        LLM_BASE_URL: '',
        LLM_API_KEY: '',
        LLM_MODEL: 'fast',
        LLM_VISION_MODEL: 'vision',
    });
    if (overrides.llm) Object.assign(config.llm, overrides.llm);
    if (overrides.fetch) config.llm.fetch = overrides.fetch;

    const { app, db } = createApp({
        config,
        fetch: overrides.remoteFetch,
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

    const request = async (pathname, { method = 'GET', body, headers: extraHeaders = {} } = {}) => {
        const headers = { Accept: 'application/json', ...extraHeaders };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const response = await fetch(`${baseUrl}${pathname}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        if (response.status === 204) return { status: response.status, data: null };
        const text = await response.text();
        let data = text;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            // Keep text body.
        }
        return { status: response.status, data };
    };

    const requestRaw = async (pathname, { method = 'POST', headers = {}, body = '' } = {}) => {
        const response = await fetch(`${baseUrl}${pathname}`, { method, headers, body });
        const text = await response.text();
        let data = text;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            // Keep text body.
        }
        return { status: response.status, data };
    };

    return { baseUrl, request, requestRaw, close };
}

function expectValidationField(response, field) {
    assert.equal(response.status, 422);
    assert.ok(
        Array.isArray(response.data?.errors?.[field]) && response.data.errors[field].length > 0,
        `expected validation errors.${field}, got ${JSON.stringify(response.data)}`,
    );
}

async function expectRejectedField(request, pathname, body, field) {
    const response = await request(pathname, { method: 'POST', body });
    expectValidationField(response, field);
}

test('game creation validates fields, metadata size and malformed JSON', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const cases = [
        [{ title: 123 }, 'title'],
        [{ title: 'x'.repeat(121) }, 'title'],
        [{ source: 'invalid' }, 'source'],
        [{ mode: 'invalid' }, 'mode'],
        [{ orientation: 'sideways' }, 'orientation'],
        [{ engine_level: 1.5 }, 'engine_level'],
        [{ engine_level: 21 }, 'engine_level'],
        [{ engine_level: 'abc' }, 'engine_level'],
        [{ initial_fen: 'not a fen' }, 'initial_fen'],
        [{ initial_fen: 123 }, 'initial_fen'],
        [{ moves: 'not-array' }, 'moves'],
        [{ variations: { id: 1 } }, 'variations'],
        [{ pgn: 123 }, 'pgn'],
        [{ metadata: ['not', 'object'] }, 'metadata'],
        [{ metadata: { pad: 'x'.repeat(20001) } }, 'metadata'],
    ];
    for (const [body, field] of cases) {
        const response = await ctx.request('/api/games', { method: 'POST', body });
        expectValidationField(response, field);
    }

    const malformed = await ctx.requestRaw('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"title":',
    });
    assert.equal(malformed.status, 400);
    assert.equal(typeof malformed.data.message, 'string');

    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: {
            title: '  Valid game  ',
            source: 'fen',
            mode: 'engine',
            orientation: 'black',
            engine_level: '10',
            initial_fen: START_FEN,
            moves: [{ san: 'e4', fen_after: FEN_AFTER_E4 }],
            variations: [],
            pgn: '[Event "Valid"]',
            metadata: { white: 'Alice' },
        },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.title, 'Valid game');
    assert.equal(created.data.source, 'fen');
    assert.equal(created.data.mode, 'engine');
    assert.equal(created.data.orientation, 'black');
    assert.equal(created.data.engine_level, 10);
    assert.equal(created.data.initial_fen, START_FEN);
    assert.equal(created.data.fen, FEN_AFTER_E4);
    assert.equal(created.data.moves.length, 1);
    assert.equal(created.data.metadata.white, 'Alice');
});

test('game update validates fields and missing games return 404', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: { title: 'Original' },
    });
    const id = created.data.id;

    const blankTitle = await ctx.request(`/api/games/${id}`, {
        method: 'PATCH',
        body: { title: '   ' },
    });
    assert.equal(blankTitle.status, 200);
    assert.equal(blankTitle.data.title, 'Original');

    const renamed = await ctx.request(`/api/games/${id}`, {
        method: 'PATCH',
        body: { title: 'Renamed' },
    });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.data.title, 'Renamed');

    const patchCases = [
        [{ fen: 'bad' }, 'fen'],
        [{ fen: '' }, 'fen'],
        [{ moves: 'bad' }, 'moves'],
        [{ variations: 'bad' }, 'variations'],
        [{ metadata: [] }, 'metadata'],
        [{ metadata: { pad: 'x'.repeat(20001) } }, 'metadata'],
        [{ pgn: 123 }, 'pgn'],
        [{ orientation: 'sideways' }, 'orientation'],
        [{ engine_level: 99 }, 'engine_level'],
        [{ engine_level: '1.5' }, 'engine_level'],
    ];
    for (const [body, field] of patchCases) {
        const response = await ctx.request(`/api/games/${id}`, { method: 'PATCH', body });
        expectValidationField(response, field);
    }

    const patched = await ctx.request(`/api/games/${id}`, {
        method: 'PATCH',
        body: {
            fen: FEN_AFTER_E4,
            orientation: 'black',
            engine_level: '3',
            pgn: null,
        },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.fen, FEN_AFTER_E4);
    assert.equal(patched.data.orientation, 'black');
    assert.equal(patched.data.engine_level, 3);
    assert.equal(patched.data.pgn, null);

    for (const [pathname, method, body] of [
        ['/api/games/999999', 'GET'],
        ['/api/games/not-a-number', 'GET'],
        ['/api/games/999999', 'PATCH', { title: 'x' }],
        ['/api/games/999999', 'DELETE'],
        ['/api/games/999999/chat', 'POST', { message: 'hello' }],
        ['/api/catalog/not-a-number', 'GET'],
        ['/api/catalog/999999', 'GET'],
        ['/api/missing-route', 'GET'],
    ]) {
        const response = await ctx.request(pathname, { method, body });
        assert.equal(response.status, 404, `${method} ${pathname}`);
        assert.equal(typeof response.data.message, 'string');
    }

    const deleted = await ctx.request(`/api/games/${id}`, { method: 'DELETE' });
    assert.equal(deleted.status, 204);
    assert.equal((await ctx.request(`/api/games/${id}`)).status, 404);
});

test('analysis, tutor and chat endpoints validate inputs', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const analyzeCases = [
        [{}, 'fen'],
        [{ fen: 'bad' }, 'fen'],
        [{ fen: START_FEN, depth: 3 }, 'depth'],
        [{ fen: START_FEN, depth: 21 }, 'depth'],
        [{ fen: START_FEN, depth: 'x' }, 'depth'],
        [{ fen: START_FEN, multipv: 0 }, 'multipv'],
        [{ fen: START_FEN, multipv: 6 }, 'multipv'],
    ];
    for (const [body, field] of analyzeCases) {
        await expectRejectedField(ctx.request, '/api/analyze', body, field);
    }

    const hintCases = [
        [{}, 'fen'],
        [{ fen: START_FEN, level: 0 }, 'level'],
        [{ fen: START_FEN, level: 4 }, 'level'],
        [{ fen: START_FEN, level: 'x' }, 'level'],
        [{ fen: START_FEN, move_history: 'bad' }, 'move_history'],
        [{ fen: START_FEN, move_history: [1] }, 'move_history'],
        [{ fen: 'bad' }, 'fen'],
    ];
    for (const [body, field] of hintCases) {
        await expectRejectedField(ctx.request, '/api/tutor/hint', body, field);
    }

    const explainCases = [
        [{ fen: START_FEN, uci: 'e2e9' }, 'uci'],
        [{ fen: START_FEN, uci: 'e2e4', move_history: 'bad' }, 'move_history'],
        [{ fen: START_FEN, uci: 'e2e4', move_history: [1] }, 'move_history'],
        [{ fen: 'bad', uci: 'e2e4' }, 'fen'],
    ];
    for (const [body, field] of explainCases) {
        await expectRejectedField(ctx.request, '/api/tutor/explain', body, field);
    }

    const engineCases = [
        [{ fen: START_FEN, skill: 21 }, 'skill'],
        [{ fen: START_FEN, skill: -1 }, 'skill'],
        [{ fen: START_FEN, skill: 1.5 }, 'skill'],
        [{ fen: START_FEN, movetime: 99 }, 'movetime'],
        [{ fen: START_FEN, movetime: 3001 }, 'movetime'],
        [{ fen: START_FEN, movetime: 'x' }, 'movetime'],
        [{ fen: 'bad' }, 'fen'],
    ];
    for (const [body, field] of engineCases) {
        await expectRejectedField(ctx.request, '/api/tutor/engine-move', body, field);
    }

    const chatCases = [
        [{}, 'message'],
        [{ message: 'hello' }, 'fen'],
        [{ message: 'hello', fen: START_FEN, move_history: 'bad' }, 'move_history'],
        [{ message: 'hello', fen: START_FEN, move_history: [1] }, 'move_history'],
        [{ message: 'hello', fen: 'bad' }, 'fen'],
    ];
    for (const [body, field] of chatCases) {
        await expectRejectedField(ctx.request, '/api/chat', body, field);
    }
    const emptyChat = await ctx.request('/api/chat', {
        method: 'POST',
        body: { message: '   ', fen: START_FEN },
    });
    assert.equal(emptyChat.status, 422);
    assert.equal(typeof emptyChat.data.message, 'string');

    const game = await ctx.request('/api/games', { method: 'POST', body: { title: 'Chat test' } });
    const gameId = game.data.id;
    for (const [body, field] of [
        [{}, 'message'],
        [{ message: 123 }, 'message'],
        [{ message: 'x'.repeat(2001) }, 'message'],
        [{ message: 'hi', fen: 'bad' }, 'fen'],
        [{ message: 'hi', fen: 123 }, 'fen'],
    ]) {
        const response = await ctx.request(`/api/games/${gameId}/chat`, { method: 'POST', body });
        expectValidationField(response, field);
    }
    const emptyGameChat = await ctx.request(`/api/games/${gameId}/chat`, {
        method: 'POST',
        body: { message: '   ', fen: START_FEN },
    });
    assert.equal(emptyGameChat.status, 422);
    assert.equal(typeof emptyGameChat.data.message, 'string');
});

test('remote import and catalog search validate query and body fields', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const remoteCases = [
        [{ platform: 'other' }, 'platform'],
        [{ platform: 'lichess', mode: 'wrong' }, 'mode'],
        [{ platform: 'chesscom', mode: 'game', input: 'abcd1234' }, 'mode'],
        [{ platform: 'lichess', mode: 'user', username: 'alice', count: 0 }, 'count'],
        [{ platform: 'lichess', mode: 'user', username: 'alice', count: 21 }, 'count'],
        [{ platform: 'lichess', mode: 'user', username: 'alice', count: 'x' }, 'count'],
        [{ platform: 'lichess', mode: 'game' }, 'input'],
        [{ platform: 'lichess', mode: 'game', input: 'bad' }, 'input'],
        [{ platform: 'lichess', mode: 'user' }, 'username'],
        [{ platform: 'lichess', mode: 'user', username: 'a b' }, 'username'],
        [{ platform: 'lichess', mode: 'user', username: 'x'.repeat(51) }, 'username'],
        [{ platform: 'chesscom', mode: 'user', username: 'erik', year: 2000 }, 'year'],
        [{ platform: 'chesscom', mode: 'user', username: 'erik', year: 2101 }, 'year'],
        [{ platform: 'chesscom', mode: 'user', username: 'erik', year: 'x' }, 'year'],
        [{ platform: 'chesscom', mode: 'user', username: 'erik', month: 0 }, 'month'],
        [{ platform: 'chesscom', mode: 'user', username: 'erik', month: 13 }, 'month'],
        [{ platform: 'chesscom', mode: 'user', username: 'erik', month: 'x' }, 'month'],
    ];
    for (const [body, field] of remoteCases) {
        const response = await ctx.request('/api/import/remote', { method: 'POST', body });
        expectValidationField(response, field);
    }

    const searchCases = [
        ['/api/catalog/search?q=' + 'x'.repeat(201), 'q'],
        ['/api/catalog/search?q=' + 'x'.repeat(201) + '&year=1972', 'q'],
        ['/api/catalog/search?year=999', 'year'],
        ['/api/catalog/search?year=3000', 'year'],
        ['/api/catalog/search?year=x', 'year'],
        ['/api/catalog/search?result=win', 'result'],
        ['/api/catalog/search?limit=0', 'limit'],
        ['/api/catalog/search?limit=51', 'limit'],
        ['/api/catalog/search?limit=x', 'limit'],
        ['/api/catalog/search?offset=-1', 'offset'],
        ['/api/catalog/search?offset=x', 'offset'],
    ];
    for (const [url, field] of searchCases) {
        const response = await ctx.request(url);
        expectValidationField(response, field);
    }

    const validSearch = await ctx.request(
        '/api/catalog/search?q=alpha&year=2020&result=1-0&limit=5&offset=0&source=seed',
    );
    assert.equal(validSearch.status, 200);
    assert.equal(validSearch.data.total, 0);
    assert.equal(validSearch.data.limit, 5);
    assert.equal(validSearch.data.offset, 0);
    assert.deepEqual(validSearch.data.items, []);
});

test('screenshot import validates mime and form fields and maps vision errors to 502', async (t) => {
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: 'key' },
        fetch: async () => {
            throw new Error('vision offline');
        },
    });
    t.after(() => ctx.close());

    const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
    );

    const upload = async (filename, type, fields = {}) => {
        const form = new FormData();
        form.append('image', new Blob([png], { type }), filename);
        for (const [key, value] of Object.entries(fields)) form.append(key, value);
        const response = await fetch(`${ctx.baseUrl}/api/import/screenshot`, {
            method: 'POST',
            body: form,
        });
        return { status: response.status, data: await response.json() };
    };

    expectValidationField(await upload('board.txt', 'text/plain'), 'image');
    expectValidationField(await upload('board.png', 'image/png', { bottom_color: 'green' }), 'bottom_color');
    expectValidationField(await upload('board.png', 'image/png', { side_to_move: 'x' }), 'side_to_move');

    const failed = await upload('board.png', 'image/png');
    assert.equal(failed.status, 502);
    assert.equal(typeof failed.data.message, 'string');
});
