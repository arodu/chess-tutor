import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

async function startTestApp(overrides = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-tutor-test-'));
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

    const { app, db } = createApp({ config });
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

    return { baseUrl, config, close, request };
}

function mockFetchOnce(payload, status = 200) {
    const calls = [];
    const fn = async (url, options) => {
        calls.push({ url, options, body: JSON.parse(options.body) });
        const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
        return new Response(body, {
            status,
            headers: { 'content-type': 'application/json' },
        });
    };
    return { fn, calls };
}

function llmResponse(content) {
    return { choices: [{ message: { role: 'assistant', content } }] };
}

test('health reports engine and AI status', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const { status, data } = await ctx.request('/api/health');
    assert.equal(status, 200);
    assert.deepEqual(data, {
        engine_available: true,
        llm_available: false,
        vision_available: false,
    });

    const up = await ctx.request('/up');
    assert.equal(up.status, 200);
    assert.equal(up.data.ok, true);
});

test('can create, list, update and delete a game', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: {
            title: 'Mi partida',
            mode: 'engine',
            orientation: 'black',
            engine_level: 3,
        },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.title, 'Mi partida');
    assert.equal(created.data.mode, 'engine');
    assert.equal(created.data.orientation, 'black');
    assert.equal(created.data.engine_level, 3);
    assert.equal(created.data.initial_fen, START_FEN);
    assert.equal(created.data.fen, START_FEN);

    const gameId = created.data.id;

    const list = await ctx.request('/api/games');
    assert.equal(list.status, 200);
    assert.equal(list.data.length, 1);
    assert.equal(list.data[0].id, gameId);
    assert.equal(list.data[0].move_count, 0);

    const fenAfterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const move = {
        san: 'e4',
        uci: 'e2e4',
        from: 'e2',
        to: 'e4',
        color: 'w',
        fen_after: fenAfterE4,
    };

    const updated = await ctx.request(`/api/games/${gameId}`, {
        method: 'PATCH',
        body: {
            fen: fenAfterE4,
            moves: [move],
            pgn: '[Event "Test"] 1. e4 *',
            title: 'Renombrada',
        },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.title, 'Renombrada');
    assert.equal(updated.data.fen, fenAfterE4);
    assert.equal(updated.data.moves.length, 1);

    const show = await ctx.request(`/api/games/${gameId}`);
    assert.equal(show.status, 200);
    assert.equal(show.data.id, gameId);
    assert.equal(show.data.moves[0].san, 'e4');
    assert.deepEqual(show.data.messages, []);

    const deleted = await ctx.request(`/api/games/${gameId}`, { method: 'DELETE' });
    assert.equal(deleted.status, 204);

    const listAfter = await ctx.request('/api/games');
    assert.equal(listAfter.data.length, 0);
});

test('accepts a custom FEN and rejects invalid FENs', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const custom = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: { title: 'Desde FEN', source: 'fen', initial_fen: custom },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.initial_fen, custom);
    assert.equal(created.data.fen, custom);

    const invalid = await ctx.request('/api/games', {
        method: 'POST',
        body: { title: 'Inválida', initial_fen: 'esto no es un fen' },
    });
    assert.equal(invalid.status, 422);

    const patchInvalid = await ctx.request(`/api/games/${created.data.id}`, {
        method: 'PATCH',
        body: { fen: 'posicion rota' },
    });
    assert.equal(patchInvalid.status, 422);
});

test('generates a default title when missing', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const { status, data } = await ctx.request('/api/games', { method: 'POST', body: {} });
    assert.equal(status, 201);
    assert.equal(data.mode, 'study');
    assert.equal(data.source, 'manual');
    assert.equal(data.orientation, 'white');
    assert.match(data.title, /^Game \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
});

test('chat uses the local engine fallback and persists messages', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const created = await ctx.request('/api/games', { method: 'POST', body: { title: 'Chat' } });
    const gameId = created.data.id;

    const chat = await ctx.request(`/api/games/${gameId}/chat`, {
        method: 'POST',
        body: { message: '¿Qué debería mover?', fen: START_FEN },
    });
    assert.equal(chat.status, 200);
    assert.equal(chat.data.source, 'engine');
    assert.equal(chat.data.user_message.role, 'user');
    assert.equal(chat.data.user_message.content, '¿Qué debería mover?');
    assert.equal(chat.data.assistant_message.role, 'assistant');
    assert.match(chat.data.assistant_message.content, /The conversational AI tutor is not configured/);

    const show = await ctx.request(`/api/games/${gameId}`);
    assert.equal(show.data.messages.length, 2);
    assert.equal(show.data.messages[0].role, 'user');
    assert.equal(show.data.messages[1].role, 'assistant');

    const empty = await ctx.request(`/api/games/${gameId}/chat`, {
        method: 'POST',
        body: { message: '   ' },
    });
    assert.equal(empty.status, 422);
});

test('analyze returns eval, lines and SAN', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const { status, data } = await ctx.request('/api/analyze', {
        method: 'POST',
        body: { fen: START_FEN, depth: 8, multipv: 2 },
    });
    assert.equal(status, 200);
    assert.equal(data.turn, 'w');
    assert.equal(typeof data.fen, 'string');
    assert.equal(typeof data.depth, 'number');
    assert.equal(typeof data.best_move, 'string');
    assert.equal(typeof data.best_move_san, 'string');
    assert.ok(['cp', 'mate'].includes(data.eval_white.type));
    assert.equal(typeof data.eval_white.value, 'number');
    assert.equal(data.lines.length, 2);
    assert.ok(data.lines[0].pv_san.length > 0);
    assert.equal(data.best_move_san, data.lines[0].pv_san[0]);
    assert.equal(data.status.turn, 'w');
    assert.equal(typeof data.status.in_check, 'boolean');
    assert.equal(typeof data.status.checkmate, 'boolean');
    assert.equal(typeof data.status.stalemate, 'boolean');
    assert.equal(typeof data.status.draw, 'boolean');
    assert.equal(typeof data.status.game_over, 'boolean');

    const invalid = await ctx.request('/api/analyze', {
        method: 'POST',
        body: { fen: 'no es un fen' },
    });
    assert.equal(invalid.status, 422);
});

test('hint levels progress from concept to exact move', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const level1 = await ctx.request('/api/tutor/hint', {
        method: 'POST',
        body: { fen: START_FEN, level: 1 },
    });
    assert.equal(level1.status, 200);
    assert.equal(level1.data.level, 1);
    assert.equal(level1.data.move, null);
    assert.equal(level1.data.source, 'engine');
    assert.match(level1.data.text, /^Hint:/);

    const level2 = await ctx.request('/api/tutor/hint', {
        method: 'POST',
        body: { fen: START_FEN, level: 2 },
    });
    assert.equal(level2.status, 200);
    assert.equal(level2.data.move, null);
    assert.match(level2.data.text, /(pawn|knight|queen|rook|bishop|king|castle)/);

    const level3 = await ctx.request('/api/tutor/hint', {
        method: 'POST',
        body: { fen: START_FEN, level: 3 },
    });
    assert.equal(level3.status, 200);
    assert.equal(level3.data.level, 3);
    assert.ok(level3.data.move);
    for (const key of ['uci', 'san', 'from', 'to']) assert.equal(typeof level3.data.move[key], 'string');
    assert.ok(level3.data.text.includes(level3.data.move.san));
});

test('explain classifies a blunder and shows a better move', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const { status, data } = await ctx.request('/api/tutor/explain', {
        method: 'POST',
        body: { fen: START_FEN, uci: 'f2f3' },
    });
    assert.equal(status, 200);
    assert.equal(data.played.san, 'f3');
    assert.equal(data.source, 'engine');
    assert.ok(['inaccuracy', 'mistake', 'blunder'].includes(data.classification));
    assert.ok(data.explanation.length > 0);
    assert.ok(data.best_move.san);
    assert.ok(data.loss_pawns > 0);
    assert.match(data.explanation, /evaluation points/);

    const analysis = await ctx.request('/api/analyze', {
        method: 'POST',
        body: { fen: START_FEN, depth: 8 },
    });
    const best = await ctx.request('/api/tutor/explain', {
        method: 'POST',
        body: { fen: START_FEN, uci: analysis.data.best_move },
    });
    assert.equal(best.status, 200);
    assert.equal(best.data.classification, 'best');

    const illegal = await ctx.request('/api/tutor/explain', {
        method: 'POST',
        body: { fen: START_FEN, uci: 'e2e5' },
    });
    assert.equal(illegal.status, 422);
});

test('engine move returns a legal move and a new position', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const { status, data } = await ctx.request('/api/tutor/engine-move', {
        method: 'POST',
        body: { fen: START_FEN, skill: 0, movetime: 150 },
    });
    assert.equal(status, 200);
    assert.ok(data.move);
    for (const key of ['uci', 'san', 'from', 'to']) assert.equal(typeof data.move[key], 'string');
    assert.notEqual(data.fen_after, START_FEN);
    assert.equal(data.fen_after.split(' ')[1], 'b');

    const checkmate = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    const terminal = await ctx.request('/api/tutor/engine-move', {
        method: 'POST',
        body: { fen: checkmate },
    });
    assert.equal(terminal.status, 503);
});

test('hint and explain use the LLM when configured', async (t) => {
    const { fn, calls } = mockFetchOnce(llmResponse('Pista generada por IA'));
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: 'test-key', model: 'fast' },
        fetch: fn,
    });
    t.after(() => ctx.close());

    const hint = await ctx.request('/api/tutor/hint', {
        method: 'POST',
        body: { fen: START_FEN, level: 1 },
    });
    assert.equal(hint.status, 200);
    assert.equal(hint.data.source, 'llm');
    assert.equal(hint.data.text, 'Pista generada por IA');

    const explain = await ctx.request('/api/tutor/explain', {
        method: 'POST',
        body: { fen: START_FEN, uci: 'f2f3' },
    });
    assert.equal(explain.status, 200);
    assert.equal(explain.data.source, 'llm');
    assert.equal(explain.data.explanation, 'Pista generada por IA');

    assert.ok(calls.length >= 2);
    for (const call of calls) {
        assert.equal(call.url, 'http://llm.test/v1/chat/completions');
        assert.equal(call.options.headers.Authorization, 'Bearer test-key');
        assert.equal(call.body.model, 'fast');
    }
});

test('falls back to the engine when the LLM fails', async (t) => {
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: 'test-key' },
        fetch: async () => new Response(JSON.stringify({ error: 'boom' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
        }),
    });
    t.after(() => ctx.close());

    const hint = await ctx.request('/api/tutor/hint', {
        method: 'POST',
        body: { fen: START_FEN, level: 3 },
    });
    assert.equal(hint.status, 200);
    assert.equal(hint.data.source, 'engine');
});

function fakePng() {
    return Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
    );
}

async function uploadScreenshot(baseUrl, fields = {}, includeFile = true) {
    const form = new FormData();
    if (includeFile) {
        form.append('image', new Blob([fakePng()], { type: 'image/png' }), 'tablero.png');
    }
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    const response = await fetch(`${baseUrl}/api/import/screenshot`, { method: 'POST', body: form });
    return { status: response.status, data: await response.json() };
}

test('supports Spanish responses via the app language header', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());
    const headers = { 'X-App-Language': 'es' };

    const created = await ctx.request('/api/games', { method: 'POST', body: {}, headers });
    assert.equal(created.status, 201);
    assert.match(created.data.title, /^Partida \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);

    const hint = await ctx.request('/api/tutor/hint', {
        method: 'POST',
        body: { fen: START_FEN, level: 1 },
        headers,
    });
    assert.equal(hint.status, 200);
    assert.match(hint.data.text, /^Pista:/);

    const explain = await ctx.request('/api/tutor/explain', {
        method: 'POST',
        body: { fen: START_FEN, uci: 'f2f3' },
        headers,
    });
    assert.equal(explain.status, 200);
    assert.match(explain.data.explanation, /puntos de evaluación/);
});

test('accepts a per-user LLM API key from the request header', async (t) => {
    const { fn, calls } = mockFetchOnce(llmResponse('BYOK hint'));
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: '', model: 'fast' },
        fetch: fn,
    });
    t.after(() => ctx.close());

    const withoutKey = await ctx.request('/api/health');
    assert.equal(withoutKey.data.llm_available, false);

    const withKey = await ctx.request('/api/health', { headers: { 'X-LLM-API-Key': 'user-key' } });
    assert.equal(withKey.data.llm_available, true);

    const hint = await ctx.request('/api/tutor/hint', {
        method: 'POST',
        body: { fen: START_FEN, level: 1 },
        headers: { 'X-LLM-API-Key': 'user-key' },
    });
    assert.equal(hint.status, 200);
    assert.equal(hint.data.source, 'llm');
    assert.equal(hint.data.text, 'BYOK hint');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options.headers.Authorization, 'Bearer user-key');
});

test('screenshot import returns 503 when vision is not configured', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const { status, data } = await uploadScreenshot(ctx.baseUrl);
    assert.equal(status, 503);
    assert.equal(typeof data.message, 'string');
});

test('screenshot import requires an image', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const { status, data } = await uploadScreenshot(ctx.baseUrl, {}, false);
    assert.equal(status, 422);
    assert.ok(data.errors?.image);
});

test('screenshot import recognizes a position with the vision model', async (t) => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const payload = llmResponse(
        JSON.stringify({
            fen,
            confidence: 0.92,
            notes: 'Posición tras 1. e4.',
            bottom_color: 'white',
        }),
    );
    const { fn, calls } = mockFetchOnce(payload);
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: 'test-key', visionModel: 'vision' },
        fetch: fn,
    });
    t.after(() => ctx.close());

    const { status, data } = await uploadScreenshot(ctx.baseUrl, { bottom_color: 'white' });
    assert.equal(status, 200);
    assert.equal(data.valid, true);
    assert.equal(data.fen, fen);
    assert.equal(data.confidence, 0.92);
    assert.equal(data.notes, 'Posición tras 1. e4.');
    assert.equal(data.bottom_color, 'white');

    assert.equal(calls.length, 1);
    const call = calls[0];
    assert.equal(call.body.model, 'vision');
    const content = call.body.messages[0].content;
    assert.equal(content[0].type, 'text');
    assert.equal(content[1].type, 'image_url');
    assert.match(content[1].image_url.url, /^data:image\//);
});

test('screenshot import applies side-to-move override and tolerates incomplete FEN', async (t) => {
    const payload = llmResponse('```json\n{"fen":"8/8/8/8/4k3/8/8/4K3 w","confidence":0.5}\n```');
    const { fn } = mockFetchOnce(payload);
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: 'test-key' },
        fetch: fn,
    });
    t.after(() => ctx.close());

    const { status, data } = await uploadScreenshot(ctx.baseUrl, { side_to_move: 'b' });
    assert.equal(status, 200);
    assert.equal(data.valid, true);
    assert.equal(data.fen, '8/8/8/8/4k3/8/8/4K3 b - - 0 1');
});

test('screenshot import reports an invalid FEN from the model without crashing', async (t) => {
    const payload = llmResponse('{"fen":"esto no sirve","confidence":0.1,"notes":"dudoso"}');
    const { fn } = mockFetchOnce(payload);
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: 'test-key' },
        fetch: fn,
    });
    t.after(() => ctx.close());

    const { status, data } = await uploadScreenshot(ctx.baseUrl);
    assert.equal(status, 200);
    assert.equal(data.valid, false);
    assert.equal(data.fen, null);
    assert.equal(data.raw_fen, 'esto no sirve');
});
