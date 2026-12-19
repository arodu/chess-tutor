import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
    CANDIDATE_ARROW_COLORS,
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_MARKS,
    CLASSIFICATION_STYLES,
    START_FEN,
    buildPgn,
    describeEval,
    describeLine,
    describeMove,
    engineLevelInfo,
    evalWhiteToPawns,
    evaluatePosition,
    formatEval,
    hasThreefoldRepetition,
    localizedSan,
    normalizeFenInput,
    positionStatus,
    repetitionKey,
    pvToSan,
    relativeTime,
    winProbWhite,
} from '../resources/js/chessUtils.js';
import enMessages from '../resources/js/locales/en/messages.js';

function makeT(messages = enMessages) {
    return (key, params = {}) => {
        const value = key.split('.').reduce((obj, part) => obj?.[part], messages);
        if (typeof value !== 'string') return key;
        return value.replace(/\{(\w+)\}/g, (_, name) =>
            params[name] === undefined ? `{${name}}` : String(params[name]),
        );
    };
}

const t = makeT();
const keyT = (key) => key;

test('engineLevelInfo clamps levels and maps bands and Elo labels', () => {
    assert.deepEqual(engineLevelInfo('not-a-level'), {
        level: 5,
        bandKey: 'easy',
        elo: 1350,
        eloLabel: '1350',
    });
    assert.equal(engineLevelInfo(-4).level, 0);
    assert.equal(engineLevelInfo(-4).bandKey, 'beginner');
    assert.equal(engineLevelInfo(3.4).level, 3);
    assert.equal(engineLevelInfo(3.5).level, 4);
    assert.equal(engineLevelInfo(4).bandKey, 'easy');
    assert.equal(engineLevelInfo(8).bandKey, 'medium');
    assert.equal(engineLevelInfo(12).bandKey, 'hard');
    assert.equal(engineLevelInfo(16).bandKey, 'expert');
    const max = engineLevelInfo(99);
    assert.equal(max.level, 20);
    assert.equal(max.elo, 3200);
    assert.equal(max.eloLabel, '3200+');
});

test('normalizeFenInput completes and validates incomplete FENs', () => {
    assert.equal(normalizeFenInput(''), null);
    assert.equal(normalizeFenInput('   '), null);
    assert.equal(normalizeFenInput('not a fen'), null);
    assert.equal(normalizeFenInput('8/8/8/8/4k3/8/8/8'), null);

    assert.equal(
        normalizeFenInput('8/8/8/8/4k3/8/8/4K3'),
        '8/8/8/8/4k3/8/8/4K3 w - - 0 1',
    );
    assert.equal(
        normalizeFenInput('8/8/8/8/4k3/8/8/4K3 b'),
        '8/8/8/8/4k3/8/8/4K3 b - - 0 1',
    );
    assert.equal(
        normalizeFenInput('8/8/8/8/4k3/8/8/4K3 w -'),
        '8/8/8/8/4k3/8/8/4K3 w - - 0 1',
    );
    assert.equal(
        normalizeFenInput('8/8/8/8/4k3/8/8/4K3 w - - 3'),
        '8/8/8/8/4k3/8/8/4K3 w - - 3 1',
    );
    assert.equal(
        normalizeFenInput('8/8/8/8/4k3/8/8/4K3 w - - 3 7 extra tokens here'),
        '8/8/8/8/4k3/8/8/4K3 w - - 3 7',
    );
});

test('pvToSan handles limits, promotions, invalid moves and invalid FENs', () => {
    assert.deepEqual(pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3'], 2), ['e4', 'e5']);
    assert.deepEqual(pvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3']), ['e4', 'e5', 'Nf3']);
    assert.deepEqual(pvToSan(START_FEN, ['e2e4', 'e2e5', 'g1f3']), []);
    assert.deepEqual(pvToSan(START_FEN, null), []);
    assert.deepEqual(pvToSan('bad fen', ['e2e4']), []);
    assert.deepEqual(pvToSan('8/P6k/8/8/8/8/8/7K w - - 0 1', ['a7a8n']), ['a8=N']);
});

test('positionStatus reports valid, terminal and invalid positions', () => {
    const start = positionStatus(START_FEN);
    assert.deepEqual(start, {
        valid: true,
        turn: 'w',
        inCheck: false,
        checkmate: false,
        stalemate: false,
        draw: false,
        gameOver: false,
    });

    const mate = positionStatus('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    assert.equal(mate.valid, true);
    assert.equal(mate.inCheck, true);
    assert.equal(mate.checkmate, true);
    assert.equal(mate.gameOver, true);

    const stalemate = positionStatus('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    assert.equal(stalemate.stalemate, true);
    assert.equal(stalemate.draw, true);
    assert.equal(stalemate.gameOver, true);

    assert.deepEqual(positionStatus('bad'), {
        valid: false,
        turn: 'w',
        inCheck: false,
        checkmate: false,
        stalemate: false,
        draw: false,
        gameOver: false,
    });
});

test('evaluation conversion helpers cover centipawns and mate scores', () => {
    assert.equal(evalWhiteToPawns(null, 'w'), 0);
    assert.equal(evalWhiteToPawns({ type: 'cp', value: 150 }, 'w'), 1.5);
    assert.equal(evalWhiteToPawns({ type: 'mate', value: 0 }, 'w'), -10);
    assert.equal(evalWhiteToPawns({ type: 'mate', value: 0 }, 'b'), 10);
    assert.equal(evalWhiteToPawns({ type: 'mate', value: 3 }, 'w'), 9.7);
    assert.equal(evalWhiteToPawns({ type: 'mate', value: -3 }, 'w'), -9.7);

    assert.equal(winProbWhite(null, 'w'), 0.5);
    assert.ok(winProbWhite({ type: 'cp', value: 100 }, 'w') > 0.5);
    assert.ok(winProbWhite({ type: 'cp', value: -100 }, 'w') < 0.5);
    assert.ok(winProbWhite({ type: 'mate', value: 0 }, 'w') < 0.5);

    assert.equal(formatEval(null, 'w'), '0.00');
    assert.equal(formatEval({ type: 'cp', value: 0 }, 'w'), '0.00');
    assert.equal(formatEval({ type: 'cp', value: 0.4 }, 'w'), '0.00');
    assert.equal(formatEval({ type: 'cp', value: 123 }, 'w'), '+1.23');
    assert.equal(formatEval({ type: 'cp', value: -45 }, 'w'), '-0.45');
    assert.equal(formatEval({ type: 'mate', value: 0 }, 'w'), '#');
    assert.equal(formatEval({ type: 'mate', value: 3 }, 'w'), 'M3');
    assert.equal(formatEval({ type: 'mate', value: -2 }, 'w'), '-M2');
});

test('buildPgn writes escaped metadata, results, dates and rejects illegal moves', () => {
    const pgn = buildPgn(
        START_FEN,
        [
            { from: 'e2', to: 'e4' },
            { from: 'e7', to: 'e5', promotion: null },
        ],
        {
            white: 'White "A"',
            black: 'Black B',
            event: 'Line\nBreak',
            site: 'https://example.test/game',
            result: '1-0',
            date: '2026-12-16',
            round: '1',
            whiteElo: 1800,
            blackElo: 1700,
            eco: 'C20',
            opening: "King's Pawn",
            timeControl: '600+0',
            variant: 'Standard',
            termination: 'Normal',
        },
    );
    assert.ok(pgn);
    assert.match(pgn, /\[Event "Line Break"\]/);
    assert.match(pgn, /\[White "White 'A'"\]/);
    assert.match(pgn, /\[Site "https:\/\/example\.test\/game"\]/);
    assert.match(pgn, /\[Date "2026\.12\.16"\]/);
    assert.match(pgn, /\[Result "1-0"\]/);
    assert.match(pgn, /\[WhiteElo "1800"\]/);
    assert.match(pgn, /1\. e4 e5/);

    const fallbackDate = buildPgn(START_FEN, [], { date: 'not-a-date', year: '2020', result: 'invalid' });
    assert.match(fallbackDate, /\[Date "2020\.\?\?\.\?\?"\]/);
    assert.match(fallbackDate, /\[Result "\*"\]/);

    const empty = buildPgn(null, [], null);
    assert.match(empty, /\[Date "\?\?\?\?\.\?\?\.\?\?"\]/);
    assert.equal(buildPgn(START_FEN, [{ from: 'e2', to: 'e5' }], null), null);
    assert.equal(buildPgn('bad fen', [], null), null);
});

test('relativeTime formats recent and older timestamps', (t) => {
    const fixedNow = new Date('2026-12-16T12:00:00Z').getTime();
    t.mock.method(Date, 'now', () => fixedNow);

    assert.equal(relativeTime(null, 'en'), '');
    assert.equal(relativeTime(new Date(fixedNow - 30_000).toISOString(), 'en'), 'now');
    assert.equal(relativeTime(new Date(fixedNow - 5 * 60_000).toISOString(), 'en'), '5 minutes ago');
    assert.equal(relativeTime(new Date(fixedNow - 2 * 3_600_000).toISOString(), 'en'), '2 hours ago');
    assert.equal(relativeTime(new Date(fixedNow - 3 * 86_400_000).toISOString(), 'en'), '3 days ago');
    const old = relativeTime(new Date(fixedNow - 40 * 86_400_000).toISOString(), 'en');
    assert.match(old, /2026/);
    assert.equal(relativeTime(new Date(fixedNow - 5 * 60_000).toISOString(), 'es'), 'hace 5 minutos');
});

test('classification constants expose expected keys', () => {
    assert.equal(CANDIDATE_ARROW_COLORS.length, 3);
    for (const key of ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder']) {
        assert.equal(typeof CLASSIFICATION_MARKS[key], 'string');
        assert.equal(typeof CLASSIFICATION_ARROW_COLORS[key], 'string');
        assert.equal(typeof CLASSIFICATION_STYLES[key], 'string');
    }
});

test('localizedSan translates Spanish piece letters and leaves English unchanged', () => {
    assert.equal(localizedSan('Nf3', 'en'), 'Nf3');
    assert.equal(localizedSan('', 'es'), '');
    assert.equal(localizedSan('O-O', 'es'), 'O-O');
    assert.equal(localizedSan('O-O-O', 'es'), 'O-O-O');
    assert.equal(localizedSan('Nf3', 'es'), 'Cf3');
    assert.equal(localizedSan('Qxd4+', 'es'), 'Dxd4+');
    assert.equal(localizedSan('Rae1', 'es'), 'Tae1');
    assert.equal(localizedSan('Bb5', 'es'), 'Ab5');
    assert.equal(localizedSan('e8=Q+', 'es'), 'e8=D+');
});

test('describeMove covers normal moves, captures, promotion, check and castling', () => {
    const start = new Chess();
    assert.equal(describeMove(start.move('e4'), t), 'Pawn e2 → e4');

    const capture = new Chess('4k3/8/8/8/3p4/8/8/3RK3 w - - 0 1');
    assert.equal(
        describeMove(capture.move('Rxd4'), t),
        'Rook d1 → d4 · captures pawn',
    );

    const promotion = new Chess('8/P6k/8/8/8/8/8/7K w - - 0 1');
    assert.equal(
        describeMove(promotion.move({ from: 'a7', to: 'a8', promotion: 'q' }), t),
        'Pawn a7 → a8 (promotes to queen)',
    );

    const check = new Chess('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
    assert.equal(describeMove(check.move('Rh8+'), t), 'Rook h1 → h8 · check');

    const castle = new Chess();
    for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']) castle.move(move);
    assert.equal(describeMove(castle.move('O-O'), t), 'Short castle (king and rook)');

    const longCastle = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    assert.equal(
        describeMove(longCastle.move('O-O-O'), t),
        'Long castle (king and rook)',
    );

    const mate = new Chess();
    for (const move of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']) mate.move(move);
    const lastMove = { ...mate.history({ verbose: true }).at(-1), piece: 'q', captured: 'p' };
    assert.match(describeMove(lastMove, t), /· checkmate!$/);
});

test('describeLine walks valid UCI lines and localizes SAN', () => {
    const line = describeLine(START_FEN, ['e2e4', 'e7e5', 'g1f3'], 2, t, 'es');
    assert.equal(line.length, 2);
    assert.equal(line[0].uci, 'e2e4');
    assert.equal(line[0].plain, 'Pawn e2 → e4');
    assert.equal(line[1].san, 'e5');

    const spanish = describeLine(START_FEN, ['e2e4', 'e7e5', 'g1f3'], 3, t, 'es');
    assert.equal(spanish[2].san, 'Cf3');
    assert.equal(spanish[2].plain, 'Knight g1 → f3');

    assert.deepEqual(describeLine('bad fen', ['e2e4'], 3, t), []);
    const stopped = describeLine(START_FEN, ['e2e4', 'e7e5', 'e2e4', 'g1f3'], 10, t);
    assert.deepEqual(stopped.map((entry) => entry.san), ['e4', 'e5']);
});

test('describeEval explains balanced, advantages and mate scores', () => {
    assert.equal(describeEval(null, 'w', t), '');
    assert.equal(describeEval({ type: 'mate', value: 0 }, 'w', t), 'Checkmate by Black');
    assert.equal(describeEval({ type: 'mate', value: 0 }, 'b', t), 'Checkmate by White');
    assert.equal(describeEval({ type: 'mate', value: 3 }, 'w', t), 'Mate for White in 3');
    assert.equal(describeEval({ type: 'mate', value: -2 }, 'w', t), 'Mate for Black in 2');
    assert.equal(describeEval({ type: 'cp', value: 0 }, 'w', t), 'Balanced position');
    assert.equal(describeEval({ type: 'cp', value: 30 }, 'w', t), 'Balanced position');
    assert.equal(describeEval({ type: 'cp', value: 50 }, 'w', t), 'Slight advantage for White');
    assert.equal(describeEval({ type: 'cp', value: -50 }, 'w', t), 'Slight advantage for Black');
    assert.equal(describeEval({ type: 'cp', value: 150 }, 'w', t), 'Advantage for White');
    assert.equal(describeEval({ type: 'cp', value: -200 }, 'w', t), 'Advantage for Black');
    assert.equal(describeEval({ type: 'cp', value: 400 }, 'w', t), 'Decisive advantage for White');
    assert.equal(describeEval({ type: 'cp', value: -500 }, 'w', t), 'Decisive advantage for Black');
});

test('evaluatePosition reports invalid structures, warnings and illegal checks', () => {
    const missingKing = evaluatePosition('8/8/8/8/4k3/8/8/8 w - - 0 1', keyT);
    assert.equal(missingKing.status, 'invalid');
    assert.ok(missingKing.details.includes('position.errorKings'));

    const badPawning = evaluatePosition('P6k/8/8/8/8/8/8/7K w - - 0 1', keyT);
    assert.equal(badPawning.status, 'invalid');
    assert.ok(badPawning.details.includes('position.errorBadPawns'));

    const adjacent = evaluatePosition('8/8/8/8/8/8/4k3/4K3 w - - 0 1', keyT);
    assert.equal(adjacent.status, 'invalid');
    assert.ok(adjacent.details.includes('position.errorKingsAdjacent'));

    const tooManyPawns = evaluatePosition('k7/8/8/8/8/P7/PPPPPPPP/K7 w - - 0 1', keyT);
    assert.equal(tooManyPawns.status, 'invalid');
    assert.ok(tooManyPawns.details.includes('position.errorPawnsMax'));

    const tooManyPieces = evaluatePosition('k7/8/8/8/8/QQQQQQQQ/PPPPPPPP/K7 w - - 0 1', keyT);
    assert.equal(tooManyPieces.status, 'invalid');
    assert.ok(tooManyPieces.details.includes('position.errorPiecesMax'));

    const excessMaterial = evaluatePosition('k7/8/8/8/8/8/PPPPPPP1/KQQQ4 w - - 0 1', keyT);
    assert.equal(excessMaterial.status, 'invalid');
    assert.ok(excessMaterial.details.includes('position.errorMaterial'));

    const wrongTurnCheck = evaluatePosition('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', keyT);
    assert.equal(wrongTurnCheck.status, 'invalid');
    assert.ok(wrongTurnCheck.details.includes('position.errorKingInCheck'));

    const queenWarning = evaluatePosition('k7/8/8/8/8/8/PPPPPPP1/KQQ5 w - - 0 1', keyT);
    assert.equal(queenWarning.status, 'warning');
    assert.ok(queenWarning.details.includes('position.warnQueens'));

    const rookWarning = evaluatePosition('k7/8/8/8/8/8/PPPPPPP1/KRRR4 w - - 0 1', keyT);
    assert.equal(rookWarning.status, 'warning');
    assert.ok(rookWarning.details.includes('position.warnRooks'));

    const knightWarning = evaluatePosition('k7/8/8/8/8/8/PPPPPPP1/KNNN4 w - - 0 1', keyT);
    assert.equal(knightWarning.status, 'warning');
    assert.ok(knightWarning.details.includes('position.warnKnights'));

    const bishopWarning = evaluatePosition('k7/8/8/8/8/8/PPPPPPP1/K1B3B1 w - - 0 1', keyT);
    assert.equal(bishopWarning.status, 'warning');
    assert.ok(bishopWarning.details.includes('position.warnBishopsDark'));
});

test('repetition helpers detect threefold repetition ignoring move counters', () => {
    assert.equal(repetitionKey(''), '');
    assert.equal(repetitionKey('bad'), '');
    assert.equal(
        repetitionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -',
    );

    const start = '8/8/8/8/8/8/4k3/4K3 w - - 0 1';
    const moved = '8/8/8/8/8/8/4k3/4K3 w - - 7 4';
    const other = '8/8/8/8/8/8/4k3/4K3 b - - 0 1';
    assert.equal(hasThreefoldRepetition([start, moved]), false);
    assert.equal(hasThreefoldRepetition([start, other, moved]), false);
    assert.equal(hasThreefoldRepetition([start, other, moved, other, start]), true);
    assert.equal(hasThreefoldRepetition(null), false);
});
