import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { importPgnText } from '../server/catalog.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

async function startTestApp(overrides = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-tutor-test-'));
    const config = loadConfig({
        ...process.env,
        DB_DATABASE: path.join(dir, 'test.sqlite'),
        CHESS_ANALYSIS_DEPTH: '8',
        CHESS_GAME_ANALYSIS_DEPTH: '6',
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
        seedCatalog: overrides.seedCatalog ?? false,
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

    return { baseUrl, config, db, close, request };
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
    assert.equal(typeof chat.data.analysis.eval_white.value, 'number');
    assert.ok(Array.isArray(chat.data.analysis.lines));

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

test('game chat forwards scoped history and reviewed move context to the tutor', async (t) => {
    const { fn, calls } = mockFetchOnce(llmResponse('Respuesta sobre la jugada revisada'));
    const ctx = await startTestApp({
        llm: { baseUrl: 'http://llm.test/v1', apiKey: 'test-key', model: 'fast' },
        fetch: fn,
    });
    t.after(() => ctx.close());

    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: { title: 'Reviewed game' },
    });
    const gameId = created.data.id;
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const reviewMove = {
        ply: 1,
        san: 'e4',
        uci: 'e2e4',
        color: 'w',
        classification: 'inaccuracy',
        best_move_san: 'd4',
        best_move_uci: 'd2d4',
        loss_pawns: 0.42,
        fen_before: START_FEN,
    };
    const chat = await ctx.request(`/api/games/${gameId}/chat`, {
        method: 'POST',
        body: {
            message: 'Explícame esta jugada.',
            fen: afterE4,
            move_history: ['e4'],
            review_move: reviewMove,
        },
    });
    assert.equal(chat.status, 200);
    assert.equal(chat.data.source, 'llm');
    assert.equal(chat.data.assistant_message.content, 'Respuesta sobre la jugada revisada');
    assert.equal(calls.length, 1);
    const prompt = calls[0].body.messages.at(-1).content;
    assert.match(prompt, /Reviewed move \(white\): e4 \(e2e4\)\./);
    assert.match(prompt, /Reviewed move classification: Inaccuracy/);
    assert.match(prompt, /Engine best alternative to the reviewed move: d4 \(d2d4\)/);
    assert.match(prompt, /Last moves \(SAN\): e4\n/);
    assert.match(prompt, /refer to the reviewed move above/);

    const invalid = await ctx.request(`/api/games/${gameId}/chat`, {
        method: 'POST',
        body: {
            message: 'Explícame esta jugada.',
            fen: afterE4,
            review_move: { san: 'e4', color: 'x' },
        },
    });
    assert.equal(invalid.status, 422);
    assert.ok(invalid.data.errors?.review_move);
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

test('game analysis endpoint runs on demand, caches by game fingerprint and rejects empty games', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const empty = await ctx.request('/api/games', { method: 'POST', body: { title: 'Empty' } });
    const emptyGet = await ctx.request(`/api/games/${empty.data.id}/analysis`);
    assert.equal(emptyGet.status, 200);
    assert.deepEqual(emptyGet.data, { analysis: null, cached: false });
    const emptyPost = await ctx.request(`/api/games/${empty.data.id}/analysis`, {
        method: 'POST',
        body: {},
    });
    assert.equal(emptyPost.status, 422);
    assert.ok(emptyPost.data.errors?.moves);

    const fenAfterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const fenAfterE5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const moves = [
        { uid: 'm1', san: 'e4', uci: 'e2e4', from: 'e2', to: 'e4', color: 'w', fen_after: fenAfterE4 },
        { uid: 'm2', san: 'e5', uci: 'e7e5', from: 'e7', to: 'e5', color: 'b', fen_after: fenAfterE5 },
    ];
    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: {
            title: 'Review',
            metadata: { white: 'Alice', black: 'Bob', result: '*', opening: 'Open Game' },
        },
    });
    const gameId = created.data.id;
    await ctx.request(`/api/games/${gameId}`, {
        method: 'PATCH',
        body: { fen: fenAfterE5, moves, pgn: '1. e4 e5 *' },
    });

    const progressBefore = await ctx.request(`/api/games/${gameId}/analysis/progress`);
    assert.equal(progressBefore.status, 200);
    assert.deepEqual(progressBefore.data, { active: false, progress: null });

    const analyzed = await ctx.request(`/api/games/${gameId}/analysis`, {
        method: 'POST',
        body: {},
    });
    assert.equal(analyzed.status, 200);
    assert.equal(analyzed.data.cached, false);
    const review = analyzed.data.analysis;
    assert.equal(review.move_count, 2);
    assert.equal(review.moves.length, 2);
    assert.equal(review.depth, 6);
    assert.equal(typeof review.accuracy.white, 'number');
    assert.equal(typeof review.accuracy.black, 'number');
    assert.equal(review.summary, null);
    assert.equal(review.summary_source, null);
    assert.ok(Array.isArray(review.key_moments));

    const listAfterAnalysis = await ctx.request('/api/games');
    const listedWithAnalysis = listAfterAnalysis.data.find((item) => item.id === gameId);
    assert.equal(listedWithAnalysis.state, 'active');
    assert.equal(listedWithAnalysis.result, null);
    assert.equal(listedWithAnalysis.has_analysis, true);

    const progressAfter = await ctx.request(`/api/games/${gameId}/analysis/progress`);
    assert.equal(progressAfter.status, 200);
    assert.deepEqual(progressAfter.data, { active: false, progress: null });

    const cachedPost = await ctx.request(`/api/games/${gameId}/analysis`, {
        method: 'POST',
        body: {},
    });
    assert.equal(cachedPost.status, 200);
    assert.equal(cachedPost.data.cached, true);
    assert.deepEqual(cachedPost.data.analysis, review);

    const cachedGet = await ctx.request(`/api/games/${gameId}/analysis`);
    assert.equal(cachedGet.status, 200);
    assert.equal(cachedGet.data.cached, true);
    assert.deepEqual(cachedGet.data.analysis, review);

    await ctx.request(`/api/games/${gameId}`, {
        method: 'PATCH',
        body: { fen: fenAfterE4, moves: [moves[0]] },
    });
    const invalidated = await ctx.request(`/api/games/${gameId}/analysis`);
    assert.deepEqual(invalidated.data, { analysis: null, cached: false });
    const listAfterChange = await ctx.request('/api/games');
    assert.equal(
        listAfterChange.data.find((item) => item.id === gameId).has_analysis,
        false,
    );

    const missing = await ctx.request('/api/games/999999/analysis');
    assert.equal(missing.status, 404);
    const missingProgress = await ctx.request('/api/games/999999/analysis/progress');
    assert.equal(missingProgress.status, 404);
});

test('games list classifies active, finished and historical games with results', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const checkmateFen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    const stalemateFen = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
    const payloads = [
        { title: 'Active game', source: 'manual', mode: 'engine' },
        { title: 'Local finished', source: 'manual', metadata: { result: '0-1' } },
        { title: 'Checkmate game', source: 'fen', initial_fen: checkmateFen },
        { title: 'Stalemate game', source: 'fen', initial_fen: stalemateFen },
        {
            title: 'Imported historic',
            source: 'lichess',
            metadata: { white: 'Alice', black: 'Bob', result: '1-0' },
        },
    ];
    for (const body of payloads) {
        const created = await ctx.request('/api/games', { method: 'POST', body });
        assert.equal(created.status, 201, created.data?.message);
    }

    const list = await ctx.request('/api/games');
    assert.equal(list.status, 200);
    const byTitle = Object.fromEntries(list.data.map((item) => [item.title, item]));

    assert.equal(byTitle['Active game'].state, 'active');
    assert.equal(byTitle['Active game'].result, null);
    assert.equal(byTitle['Active game'].has_analysis, false);

    assert.equal(byTitle['Local finished'].state, 'finished');
    assert.equal(byTitle['Local finished'].result, '0-1');
    assert.equal(byTitle['Local finished'].has_analysis, false);

    assert.equal(byTitle['Checkmate game'].state, 'finished');
    assert.equal(byTitle['Checkmate game'].result, '0-1');
    assert.equal(byTitle['Stalemate game'].state, 'finished');
    assert.equal(byTitle['Stalemate game'].result, '1/2-1/2');

    assert.equal(byTitle['Imported historic'].state, 'historical');
    assert.equal(byTitle['Imported historic'].result, '1-0');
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
    assert.ok(level1.data.analysis);
    assert.equal(typeof level1.data.analysis.eval_white.value, 'number');
    assert.ok(level1.data.analysis.lines.length > 0);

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


test('accepts PGN imports and persists variations', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const fenAfterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const fenAfterE5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const moveE4 = { uid: 'm1', san: 'e4', uci: 'e2e4', from: 'e2', to: 'e4', color: 'w', fen_after: fenAfterE4 };
    const moveE5 = { uid: 'm2', san: 'e5', uci: 'e7e5', from: 'e7', to: 'e5', color: 'b', fen_after: fenAfterE5 };
    const variationMove = {
        uid: 'v1',
        san: 'd4',
        uci: 'd2d4',
        from: 'd2',
        to: 'd4',
        color: 'w',
        fen_after: 'rnbqkbnr/pppppppp/8/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2',
    };

    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: {
            title: 'Imported PGN',
            source: 'pgn',
            initial_fen: START_FEN,
            fen: fenAfterE5,
            moves: [moveE4, moveE5],
            pgn: '[Event "Test"]\n\n1. e4 e5 *',
        },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.source, 'pgn');
    assert.equal(created.data.fen, fenAfterE5);
    assert.equal(created.data.moves.length, 2);
    assert.deepEqual(created.data.variations, []);
    assert.match(created.data.pgn, /1\. e4 e5/);

    const updated = await ctx.request(`/api/games/${created.data.id}`, {
        method: 'PATCH',
        body: {
            variations: [
                { id: 'var-1', parentId: 'main', parentPly: 1, moves: [variationMove] },
            ],
        },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.variations.length, 1);
    assert.equal(updated.data.variations[0].parentPly, 1);
    assert.equal(updated.data.variations[0].moves[0].san, 'd4');

    const show = await ctx.request(`/api/games/${created.data.id}`);
    assert.equal(show.status, 200);
    assert.equal(show.data.moves.length, 2);
    assert.equal(show.data.variations[0].moves[0].uci, 'd2d4');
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


test('persists game metadata and validates it', async (t) => {
    const ctx = await startTestApp();
    t.after(() => ctx.close());

    const metadata = {
        platform: 'lichess',
        url: 'https://lichess.org/abcd1234',
        white: 'Alice',
        black: 'Bob',
        whiteElo: 1800,
        blackElo: 1750,
        result: '1-0',
        date: '2026-12-15',
        event: 'Rated rapid game',
        opening: 'King\'s Pawn Game',
        eco: 'C20',
        timeControl: '600+0',
        timeClass: 'rapid',
    };
    const created = await ctx.request('/api/games', {
        method: 'POST',
        body: { title: 'Imported', source: 'lichess', metadata },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.source, 'lichess');
    assert.deepEqual(created.data.metadata, metadata);

    const list = await ctx.request('/api/games');
    assert.equal(list.data[0].metadata.white, 'Alice');
    assert.equal(list.data[0].metadata.date, '2026-12-15');

    const patched = await ctx.request(`/api/games/${created.data.id}`, {
        method: 'PATCH',
        body: { metadata: { ...metadata, white: 'Alicia' } },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.data.metadata.white, 'Alicia');

    const invalid = await ctx.request(`/api/games/${created.data.id}`, {
        method: 'PATCH',
        body: { metadata: ['not', 'an', 'object'] },
    });
    assert.equal(invalid.status, 422);
});

function remoteFetchMock(handler) {
    const calls = [];
    const fn = async (url, options = {}) => {
        const headers = options.headers || {};
        const call = { url: String(url), accept: headers.Accept, userAgent: headers['User-Agent'] };
        calls.push(call);
        const result = await handler(call);
        if (result instanceof Response) return result;
        const body = typeof result.body === 'string' ? result.body : JSON.stringify(result.body);
        return new Response(body, {
            status: result.status ?? 200,
            headers: { 'content-type': result.contentType ?? 'application/json' },
        });
    };
    return { fn, calls };
}

const SAMPLE_PGN = `[Event "Rated rapid game"]
[Site "https://lichess.org/abcd1234"]
[Date "2026.12.15"]
[Round "-"]
[White "thibault"]
[Black "Rival"]
[Result "1-0"]
[WhiteElo "1829"]
[BlackElo "1832"]
[TimeControl "600+0"]
[Variant "Standard"]
[ECO "C20"]
[Opening "King's Pawn Game"]
[Termination "Normal"]

1. e4 e5 2. Nf3 Nc6 1-0`;

function lichessGameJson() {
    return {
        id: 'abcd1234',
        rated: true,
        speed: 'blitz',
        perf: 'blitz',
        variant: 'standard',
        status: 'resign',
        createdAt: Date.UTC(2026, 11, 15, 10, 0, 0),
        lastMoveAt: Date.UTC(2026, 11, 15, 10, 5, 0),
        opening: { eco: 'C20', name: "King's Pawn Game" },
        clock: { initial: 600, increment: 0 },
        players: {
            white: { user: { name: 'thibault' }, rating: 1829 },
            black: { user: { name: 'Rival' }, rating: 1832 },
        },
        pgn: SAMPLE_PGN,
    };
}

test('imports remote Lichess games with metadata', async (t) => {
    const gameJson = lichessGameJson();
    const { fn, calls } = remoteFetchMock((call) => {
        if (call.accept === 'application/x-ndjson') {
            return { body: `${JSON.stringify(gameJson)}\n`, contentType: 'application/x-ndjson' };
        }
        if (call.accept === 'application/x-chess-pgn') {
            return { body: SAMPLE_PGN, contentType: 'application/x-chess-pgn' };
        }
        if (call.accept === 'application/json') return { body: gameJson };
        return { status: 404, body: {} };
    });
    const ctx = await startTestApp({ remoteFetch: fn });
    t.after(() => ctx.close());

    const byUser = await ctx.request('/api/import/remote', {
        method: 'POST',
        body: { platform: 'lichess', mode: 'user', username: 'thibault', count: 7 },
    });
    assert.equal(byUser.status, 200);
    assert.equal(byUser.data.games.length, 1);
    assert.equal(byUser.data.games[0].metadata.platform, 'lichess');
    assert.equal(byUser.data.games[0].metadata.white, 'thibault');
    assert.equal(byUser.data.games[0].metadata.whiteElo, 1829);
    assert.equal(byUser.data.games[0].metadata.date, '2026-12-15');
    assert.equal(byUser.data.games[0].metadata.timeClass, 'blitz');
    assert.equal(byUser.data.games[0].metadata.opening, "King's Pawn Game");
    assert.equal(byUser.data.games[0].metadata.url, 'https://lichess.org/abcd1234');
    assert.match(byUser.data.games[0].pgn, /1\. e4 e5/);

    const firstCall = calls[0];
    assert.match(firstCall.url, /lichess\.org\/api\/games\/user\/thibault\?/);
    assert.match(firstCall.url, /max=7/);
    assert.match(firstCall.userAgent, /chess-tutor/);

    const byGame = await ctx.request('/api/import/remote', {
        method: 'POST',
        body: {
            platform: 'lichess',
            mode: 'game',
            input: 'https://lichess.org/abcd1234/black#12',
        },
    });
    assert.equal(byGame.status, 200);
    assert.equal(byGame.data.games.length, 1);
    assert.equal(byGame.data.games[0].metadata.platform, 'lichess');
    assert.match(byGame.data.games[0].metadata.url, /lichess\.org\/abcd1234/);

    const invalidUrl = await ctx.request('/api/import/remote', {
        method: 'POST',
        body: { platform: 'lichess', mode: 'game', input: 'not a game' },
    });
    assert.equal(invalidUrl.status, 422);

    const invalidPlatform = await ctx.request('/api/import/remote', {
        method: 'POST',
        body: { platform: 'other', mode: 'user', username: 'thibault' },
    });
    assert.equal(invalidPlatform.status, 422);
});

test('imports remote Chess.com monthly games with rich metadata', async (t) => {
    const ccPgn1 = `[Event "Daily game"]
[Site "Chess.com"]
[Date "2009.10.01"]
[Round "-"]
[White "erik"]
[Black "other"]
[Result "1-0"]
[ECO "C20"]

1. e4 e5 1-0`;
    const ccPgn2 = `[Event "Daily game"]
[Site "Chess.com"]
[Date "2009.10.02"]
[Round "-"]
[White "other"]
[Black "erik"]
[Result "0-1"]
[ECO "C40"]

1. e4 e5 2. Nf3 0-1`;
    const { fn, calls } = remoteFetchMock(() => ({
        body: {
            games: [
                {
                    url: 'https://www.chess.com/game/daily/111',
                    pgn: ccPgn1,
                    end_time: 1254438881,
                    time_control: '600',
                    time_class: 'rapid',
                    rules: 'chess',
                    rated: true,
                    white: { username: 'erik', rating: 1800 },
                    black: { username: 'other', rating: 1700 },
                    accuracies: { white: 88.5, black: 81.2 },
                },
                {
                    url: 'https://www.chess.com/game/daily/222',
                    pgn: ccPgn2,
                    end_time: 1254525281,
                    time_control: '600+5',
                    time_class: 'rapid',
                    rules: 'chess',
                    rated: true,
                    white: { username: 'other', rating: 1700 },
                    black: { username: 'erik', rating: 1810 },
                    accuracies: { white: 75.1, black: 90.3 },
                },
            ],
        },
    }));
    const ctx = await startTestApp({ remoteFetch: fn });
    t.after(() => ctx.close());

    const res = await ctx.request('/api/import/remote', {
        method: 'POST',
        body: {
            platform: 'chesscom',
            mode: 'user',
            username: 'erik',
            count: 1,
            year: 2009,
            month: 10,
        },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.games.length, 1);
    assert.match(calls[0].url, /api\.chess\.com\/pub\/player\/erik\/games\/2009\/10/);
    const meta = res.data.games[0].metadata;
    assert.equal(meta.platform, 'chesscom');
    assert.equal(meta.black, 'erik');
    assert.equal(meta.blackElo, 1810);
    assert.equal(meta.timeClass, 'rapid');
    assert.equal(meta.blackAccuracy, 90.3);
    assert.equal(meta.url, 'https://www.chess.com/game/daily/222');
    assert.equal(meta.date, '2009-10-02');
    assert.match(res.data.games[0].pgn, /2\. Nf3/);

    const unsupported = await ctx.request('/api/import/remote', {
        method: 'POST',
        body: { platform: 'chesscom', mode: 'game', input: 'https://www.chess.com/game/daily/1' },
    });
    assert.equal(unsupported.status, 422);
});

test('loads the daily puzzle without saving a game', async (t) => {
    const startAfterE5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const dailyPayload = {
        game: {
            id: 'nWorJXHw',
            perf: { key: 'rapid', name: 'Rapid' },
            rated: true,
            players: [
                { name: 'Alice', id: 'alice', color: 'white', rating: 1900 },
                { name: 'Bob', id: 'bob', color: 'black', rating: 1850 },
            ],
            pgn: '1. e4 e5',
            clock: '5+0',
        },
        puzzle: {
            id: 'puz123',
            rating: 1500,
            plays: 100,
            solution: ['g1f3', 'b8c6'],
            themes: ['development', 'short'],
            fen: startAfterE5,
            lastMove: 'e7e5',
            initialPly: 2,
        },
    };
    const { fn } = remoteFetchMock(() => ({ body: dailyPayload }));
    const ctx = await startTestApp({ remoteFetch: fn });
    t.after(() => ctx.close());

    const res = await ctx.request('/api/puzzles/daily');
    assert.equal(res.status, 200);
    assert.equal(res.data.puzzle.id, 'puz123');
    assert.equal(res.data.puzzle.player_color, 'white');
    assert.equal(res.data.puzzle.rating, 1500);
    assert.equal(res.data.puzzle.line.length, 2);
    assert.equal(res.data.puzzle.line[0].san, 'Nf3');
    assert.equal(res.data.puzzle.line[1].san, 'Nc6');
    assert.equal(res.data.game.id, null);
    assert.equal(res.data.game.source, 'puzzle');
    assert.equal(res.data.game.title, 'Daily puzzle');
    assert.equal(res.data.game.moves.length, 2);
    assert.equal(res.data.game.metadata.platform, 'lichess');
    assert.equal(res.data.game.orientation, 'white');

    const games = await ctx.request('/api/games');
    assert.equal(games.data.length, 0);

    const chat = await ctx.request('/api/chat', {
        method: 'POST',
        body: { message: 'What should I move?', fen: startAfterE5 },
    });
    assert.equal(chat.status, 200);
    assert.equal(chat.data.user_message.content, 'What should I move?');
    assert.equal(chat.data.assistant_message.role, 'assistant');
    assert.equal(chat.data.assistant_message.content.length > 0, true);
    assert.ok(chat.data.analysis);
    assert.ok(Array.isArray(chat.data.analysis.lines));
    assert.equal((await ctx.request('/api/games')).data.length, 0);
});

test('searches the seeded historical catalog and imports PGN collections', async (t) => {
    const ctx = await startTestApp({ seedCatalog: true });
    t.after(() => ctx.close());

    const morphy = await ctx.request('/api/catalog/search?q=morphy');
    assert.equal(morphy.status, 200);
    assert.equal(morphy.data.total, 1);
    assert.match(morphy.data.items[0].metadata.white, /Morphy/);
    assert.equal(morphy.data.items[0].source, 'seed');

    const byYear = await ctx.request('/api/catalog/search?year=1972');
    assert.equal(byYear.status, 200);
    assert.equal(byYear.data.total, 1);
    assert.match(byYear.data.items[0].metadata.white, /Fischer/);

    const detail = await ctx.request(`/api/catalog/${morphy.data.items[0].id}`);
    assert.equal(detail.status, 200);
    assert.match(detail.data.pgn, /\[Event /);
    assert.match(detail.data.pgn, /1\.e4/);

    const missing = await ctx.request('/api/catalog/999999');
    assert.equal(missing.status, 404);

    const extraPgn = `[Event "Test Event"]
[Site "Test"]
[Date "2020.01.02"]
[Round "1"]
[White "Alpha"]
[Black "Beta"]
[Result "1-0"]

1. d4 d5 2. c4 1-0`;
    const first = importPgnText(ctx.db, extraPgn, { source: 'test' });
    assert.equal(first.created, 1);
    const second = importPgnText(ctx.db, extraPgn, { source: 'test' });
    assert.equal(second.created, 0);
    assert.equal(second.updated, 1);

    const alpha = await ctx.request('/api/catalog/search?q=alpha');
    assert.equal(alpha.status, 200);
    assert.equal(alpha.data.total, 1);
    assert.equal(alpha.data.items[0].metadata.white, 'Alpha');
});
