import test from 'node:test';
import assert from 'node:assert/strict';
import {
    START_FEN,
    applyUci,
    legalMoves,
    normalizeFen,
    pvToSan,
    status,
    turn,
    validateFen,
} from '../server/chess.js';

test('validateFen checks type, king counts and syntax', () => {
    assert.equal(validateFen(null), 'Invalid FEN.');
    assert.equal(validateFen(123), 'Invalid FEN.');
    assert.match(validateFen('8/8/8/8/8/8/8/8 w - - 0 1'), /exactly one white king/);
    assert.match(validateFen('K7k/8/8/8/8/8/8/8 w - - 0 1'), /Invalid FEN:/);
    assert.equal(validateFen(START_FEN), null);
});

test('normalizeFen fills missing fields and rejects invalid positions', () => {
    assert.equal(normalizeFen(''), null);
    assert.equal(normalizeFen('   '), null);
    assert.equal(normalizeFen('8/8/8/8/4k3/8/8/8'), null);

    assert.equal(normalizeFen('8/8/8/8/4k3/8/8/4K3'), '8/8/8/8/4k3/8/8/4K3 w - - 0 1');
    assert.equal(normalizeFen('8/8/8/8/4k3/8/8/4K3 b'), '8/8/8/8/4k3/8/8/4K3 b - - 0 1');
    assert.equal(
        normalizeFen('8/8/8/8/4k3/8/8/4K3 w -'),
        '8/8/8/8/4k3/8/8/4K3 w - - 0 1',
    );
    assert.equal(
        normalizeFen('8/8/8/8/4k3/8/8/4K3 w - - 4'),
        '8/8/8/8/4k3/8/8/4K3 w - - 4 1',
    );
    assert.equal(
        normalizeFen('8/8/8/8/4k3/8/8/4K3 b KQkq a3 4 9 extra'),
        '8/8/8/8/4k3/8/8/4K3 b KQkq - 4 9',
    );
    assert.equal(
        normalizeFen('8/8/8/8/4k3/8/8/4K3 x - - x 0'),
        '8/8/8/8/4k3/8/8/4K3 w - - 0 1',
    );
});

test('turn and status inspect FEN state', () => {
    assert.equal(turn(START_FEN), 'w');
    assert.equal(turn('8/8/8/8/4k3/8/8/4K3 b - - 0 1'), 'b');
    assert.equal(turn('malformed'), 'w');

    assert.deepEqual(status(START_FEN), {
        turn: 'w',
        in_check: false,
        checkmate: false,
        stalemate: false,
        draw: false,
        game_over: false,
    });

    const mate = status('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    assert.equal(mate.in_check, true);
    assert.equal(mate.checkmate, true);
    assert.equal(mate.game_over, true);
});

test('legalMoves lists moves and promotion choices', () => {
    const start = legalMoves(START_FEN);
    assert.equal(start.length, 20);
    assert.equal(typeof start[0].san, 'string');
    assert.equal(typeof start[0].from, 'string');
    assert.equal(typeof start[0].to, 'string');
    assert.equal(start[0].promotion, null);

    const promotions = legalMoves('8/P6k/8/8/8/8/8/7K w - - 0 1').filter(
        (move) => move.from === 'a7' && move.to === 'a8',
    );
    assert.equal(promotions.length, 4);
    assert.deepEqual(
        promotions.map((move) => move.promotion).sort(),
        ['b', 'n', 'q', 'r'],
    );
    assert.ok(promotions.some((move) => move.uci === 'a7a8n'));
});

test('applyUci applies normal moves and promotions and rejects invalid input', () => {
    assert.equal(applyUci(START_FEN, null), null);
    assert.equal(applyUci(START_FEN, 'e2e'), null);
    assert.equal(applyUci(START_FEN, 'e2e5'), null);
    assert.equal(applyUci(START_FEN, 'e7e5'), null);

    const normal = applyUci(START_FEN, 'e2e4');
    assert.equal(normal.san, 'e4');
    assert.equal(normal.uci, 'e2e4');
    assert.equal(normal.from, 'e2');
    assert.equal(normal.to, 'e4');
    assert.equal(normal.promotion, null);
    assert.equal(normal.color, 'w');
    assert.equal(typeof normal.fen_after, 'string');

    const knight = applyUci('8/P6k/8/8/8/8/8/7K w - - 0 1', 'a7a8n');
    assert.equal(knight.san, 'a8=N');
    assert.equal(knight.uci, 'a7a8n');
    assert.equal(knight.promotion, 'n');
    assert.equal(knight.color, 'w');

    const defaultQueen = applyUci('8/P6k/8/8/8/8/8/7K w - - 0 1', 'a7a8');
    assert.equal(defaultQueen.promotion, 'q');
    assert.equal(defaultQueen.san, 'a8=Q');
});

test('pvToSan converts valid prefixes, promotions and stops on illegal moves', () => {
    assert.deepEqual(pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3']), ['e4', 'e5', 'Nf3']);
    assert.deepEqual(pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3'], 2), ['e4', 'e5']);
    assert.deepEqual(pvToSan(START_FEN, ['e2e4', 'e2e5', 'g1f3']), ['e4']);
    assert.deepEqual(pvToSan(START_FEN, ['e2e4', 'bad', 'g1f3']), ['e4']);
    assert.deepEqual(pvToSan(START_FEN, null), []);
    assert.deepEqual(pvToSan('8/P6k/8/8/8/8/8/7K w - - 0 1', ['a7a8q', 'h7h6']), [
        'a8=Q',
        'Kh6',
    ]);
});
