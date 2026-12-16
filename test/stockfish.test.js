import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ServiceError } from '../server/errors.js';
import { Stockfish } from '../server/stockfish.js';

function executableScript(t, body) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-stockfish-test-'));
    const file = path.join(dir, 'fake-stockfish');
    fs.writeFileSync(file, `#!/usr/bin/env node\n${body}`);
    fs.chmodSync(file, 0o755);
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return file;
}

function makeConfig(binary, overrides = {}) {
    return {
        root: process.cwd(),
        stockfish: {
            path: binary,
            fallbacks: [],
            analysisDepth: 8,
            engineTimeout: 5,
            ...overrides,
        },
    };
}

test('Stockfish binaryPath and available select an executable fallback only', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-stockfish-path-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const executable = path.join(dir, 'engine');
    const nonExecutable = path.join(dir, 'readonly');
    const directory = path.join(dir, 'folder');
    fs.writeFileSync(executable, '#!/bin/sh\nexit 0\n');
    fs.chmodSync(executable, 0o755);
    fs.writeFileSync(nonExecutable, '#!/bin/sh\nexit 0\n');
    fs.chmodSync(nonExecutable, 0o644);
    fs.mkdirSync(directory);

    const config = makeConfig(path.join(dir, 'missing'), {
        fallbacks: ['', null, directory, nonExecutable, executable],
    });
    const engine = new Stockfish(config);
    assert.equal(engine.binaryPath(), executable);
    assert.equal(engine.available(), true);

    const missing = new Stockfish(makeConfig(path.join(dir, 'missing'), { fallbacks: [] }));
    assert.equal(missing.binaryPath(), null);
    assert.equal(missing.available(), false);
});

test('Stockfish query rejects when no binary is available', async () => {
    const engine = new Stockfish(makeConfig('/definitely/missing/stockfish', { fallbacks: [] }));
    await assert.rejects(
        () => engine.analyze('8/8/8/8/4k3/8/8/4K3 w - - 0 1'),
        (error) => {
            assert.ok(error instanceof ServiceError);
            assert.equal(error.status, 503);
            return true;
        },
    );
});

test('Stockfish parses UCI info lines and bestmove from a fake engine', async (t) => {
    const fakeEngine = executableScript(
        t,
        `
const readline = require('node:readline');
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
    if (line.startsWith('go ')) {
        console.log('info depth 8 multipv 1 score cp 34 pv e2e4 e7e5');
        console.log('info depth 8 multipv 2 score cp 12 lowerbound pv d2d4');
        console.log('info depth 7 score cp 20 pv');
        console.log('info depth 6 multipv 2 score cp 18 pv d2d4 g8f6');
        console.log('info string ignored');
        console.log('bestmove e2e4 ponder e7e5');
    } else if (line === 'quit') {
        process.exit(0);
    }
});
`,
    );
    const engine = new Stockfish(makeConfig(fakeEngine));

    const analysis = await engine.analyze(
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        8,
        2,
    );
    assert.equal(analysis.depth, 8);
    assert.equal(analysis.best_move, 'e2e4');
    assert.equal(analysis.best_move_san, 'e4');
    assert.deepEqual(analysis.eval_white, { type: 'cp', value: 34 });
    assert.equal(analysis.lines.length, 2);
    assert.deepEqual(analysis.lines.map((line) => line.multipv), [1, 2]);
    assert.deepEqual(analysis.lines[0].pv_san, ['e4', 'e5']);
    assert.deepEqual(analysis.lines[1].pv_san, ['d4', 'Nf6']);
    assert.equal(analysis.lines[1].score_white.value, 18);
    assert.equal(analysis.status.turn, 'w');

    assert.equal(
        await engine.bestMove('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 3, 200),
        'e2e4',
    );
});

test('Stockfish formatAnalysis handles empty info, checkmate, mate scores and invalid moves', () => {
    const engine = new Stockfish(makeConfig('/missing'));
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    const empty = engine.formatAnalysis(start, { info: [], bestmove: null });
    assert.equal(empty.best_move, null);
    assert.equal(empty.best_move_san, null);
    assert.equal(empty.depth, 0);
    assert.deepEqual(empty.eval_white, { type: 'cp', value: 0 });
    assert.deepEqual(empty.lines, []);

    const none = engine.formatAnalysis(start, { info: [], bestmove: '(none)' });
    assert.equal(none.best_move, null);

    const invalidMove = engine.formatAnalysis(start, { info: [], bestmove: 'e2e5' });
    assert.equal(invalidMove.best_move, 'e2e5');
    assert.equal(invalidMove.best_move_san, null);

    const blackToMove = engine.formatAnalysis(
        'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        {
            info: [
                {
                    multipv: 1,
                    depth: 7,
                    score_type: 'cp',
                    score_value: 50,
                    pv: ['e7e5'],
                },
            ],
            bestmove: 'e7e5',
        },
    );
    assert.equal(blackToMove.eval_white.value, -50);
    assert.deepEqual(blackToMove.lines[0].pv_san, ['e5']);

    const mate = engine.formatAnalysis('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', {
        info: [{ multipv: 1, depth: 3, score_type: 'mate', score_value: 0, pv: [] }],
        bestmove: null,
    });
    assert.equal(mate.eval_white.type, 'mate');
    assert.equal(Math.abs(mate.eval_white.value), 0);

    const checkmateFallback = engine.formatAnalysis(
        'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
        { info: [], bestmove: null },
    );
    assert.deepEqual(checkmateFallback.eval_white, { type: 'mate', value: 0 });
    assert.equal(checkmateFallback.status.checkmate, true);
});
