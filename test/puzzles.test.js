import test from 'node:test';
import assert from 'node:assert/strict';
import { AppError } from '../server/errors.js';
import { fetchDailyPuzzle } from '../server/puzzles.js';
import { START_FEN } from '../server/chess.js';

const RESPONSE_HEADERS = { 'content-type': 'application/json' };

function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), { status, headers: RESPONSE_HEADERS });
}

function assertPuzzleError(status = 502) {
    return (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.status, status);
        assert.equal(typeof error.message, 'string');
        assert.ok(error.message.length > 0);
        return true;
    };
}

test('fetchDailyPuzzle maps network, HTTP, JSON and payload errors', async () => {
    await assert.rejects(
        () =>
            fetchDailyPuzzle({
                fetchImpl: async () => {
                    throw new Error('offline');
                },
            }),
        assertPuzzleError(),
    );

    await assert.rejects(
        () => fetchDailyPuzzle({ fetchImpl: async () => new Response('unavailable', { status: 503 }) }),
        (error) => assertPuzzleError()(error) && /503/.test(error.message),
    );

    await assert.rejects(
        () => fetchDailyPuzzle({ fetchImpl: async () => new Response('not json', { status: 200 }) }),
        assertPuzzleError(),
    );

    const invalidPayloads = [
        {},
        { puzzle: { id: 'p1', fen: 'bad', solution: ['e2e4'] } },
        { puzzle: { id: 'p1', fen: START_FEN, solution: [] } },
        { puzzle: { id: 'p1', fen: START_FEN, solution: [123] } },
        { puzzle: { id: 'p1', fen: START_FEN, solution: ['e2e5'] } },
    ];
    for (const payload of invalidPayloads) {
        await assert.rejects(
            () => fetchDailyPuzzle({ fetchImpl: async () => jsonResponse(payload) }),
            assertPuzzleError(),
        );
    }
});

test('fetchDailyPuzzle returns minimal puzzle data with safe defaults', async () => {
    const fen = '8/P6k/8/8/8/8/8/7K w - - 0 1';
    const result = await fetchDailyPuzzle({
        fetchImpl: async () =>
            jsonResponse({
                puzzle: {
                    id: 'p1',
                    rating: '1500',
                    plays: '25',
                    fen,
                    solution: ['a7a8q'],
                    themes: ['promotion', 7],
                },
                game: {},
            }),
    });

    assert.equal(result.puzzle.id, 'p1');
    assert.equal(result.puzzle.source, 'lichess');
    assert.equal(result.puzzle.rating, 1500);
    assert.equal(result.puzzle.plays, 25);
    assert.deepEqual(result.puzzle.themes, ['promotion', '7']);
    assert.equal(result.puzzle.player_color, 'white');
    assert.equal(result.puzzle.url, 'https://lichess.org/training/p1');
    assert.deepEqual(result.puzzle.solution, ['a7a8q']);
    assert.equal(result.puzzle.line.length, 1);
    assert.equal(result.puzzle.line[0].san, 'a8=Q');
    assert.equal(result.puzzle.line[0].uci, 'a7a8q');
    assert.equal(result.puzzle.line[0].promotion, 'q');
    assert.equal(result.puzzle.line[0].color, 'w');
    assert.equal(result.puzzle.line[0].fen_before, fen);
    assert.equal(result.puzzle.final_fen, result.puzzle.line[0].fen_after);

    assert.equal(result.game.id, null);
    assert.equal(result.game.source, 'puzzle');
    assert.equal(result.game.mode, 'study');
    assert.equal(result.game.fen, fen);
    assert.deepEqual(result.game.moves, []);
    assert.equal(result.game.metadata.platform, 'lichess');
    assert.equal(result.game.orientation, 'white');
    assert.equal(typeof result.game.title, 'string');
});

test('fetchDailyPuzzle handles black-to-move puzzles and missing numeric metadata', async () => {
    const fen = '4k3/8/8/8/8/8/8/4K2r b - - 0 1';
    const result = await fetchDailyPuzzle({
        fetchImpl: async () =>
            jsonResponse({
                puzzle: {
                    id: 'black1',
                    rating: 'bad',
                    plays: 'bad',
                    fen,
                    solution: ['h1h8'],
                    themes: 'not-an-array',
                },
                game: {
                    id: 'game1234',
                    rated: false,
                    clock: '3+2',
                    perf: { key: 'blitz' },
                    players: [{ color: 'black', id: 'bob', rating: 1800 }],
                },
            }),
    });

    assert.equal(result.puzzle.player_color, 'black');
    assert.equal(result.puzzle.rating, null);
    assert.equal(result.puzzle.plays, null);
    assert.deepEqual(result.puzzle.themes, []);
    assert.equal(result.game.orientation, 'black');
    assert.equal(result.game.metadata.url, 'https://lichess.org/game1234');
    assert.equal(result.game.metadata.gameId, 'game1234');
    assert.equal(result.game.metadata.black, 'bob');
    assert.equal(result.game.metadata.blackElo, 1800);
    assert.equal(result.game.metadata.timeControl, '3+2');
    assert.equal(result.game.metadata.timeClass, 'blitz');
    assert.equal(result.game.metadata.rated, false);
    assert.equal(result.puzzle.line[0].san, 'Rh8');
});

test('fetchDailyPuzzle walks game history, merges metadata and falls back when history is incompatible', async () => {
    const pgn = `[Event "Daily puzzle"]
[Site "https://lichess.org/abcd1234"]
[Date "2026.12.16"]
[White "Alice"]
[Black "Bob"]
[Result "*"]

1. e4 e5 *`;
    const afterE5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const withHistory = await fetchDailyPuzzle({
        fetchImpl: async () =>
            jsonResponse({
                puzzle: {
                    id: 'hist1234',
                    rating: 1600,
                    plays: 10,
                    fen: afterE5,
                    solution: ['g1f3', 'b8c6'],
                    themes: ['development'],
                },
                game: {
                    id: 'abcd1234',
                    rated: true,
                    clock: '5+0',
                    perf: { key: 'rapid' },
                    players: [
                        { name: 'Alice', color: 'white', rating: 1900 },
                        { id: 'bob', color: 'black', rating: 1850 },
                    ],
                    pgn,
                },
            }),
    });

    assert.equal(withHistory.game.initial_fen, START_FEN);
    assert.equal(withHistory.game.fen, afterE5);
    assert.equal(withHistory.game.moves.length, 2);
    assert.equal(withHistory.game.moves[0].san, 'e4');
    assert.equal(withHistory.game.moves[1].san, 'e5');
    assert.equal(withHistory.game.pgn, pgn);
    assert.equal(withHistory.game.metadata.white, 'Alice');
    assert.equal(withHistory.game.metadata.black, 'bob');
    assert.equal(withHistory.game.metadata.whiteElo, 1900);
    assert.equal(withHistory.game.metadata.blackElo, 1850);
    assert.equal(withHistory.game.metadata.timeControl, '5+0');
    assert.equal(withHistory.game.metadata.timeClass, 'rapid');
    assert.equal(withHistory.game.metadata.rated, true);
    assert.equal(withHistory.puzzle.line[0].san, 'Nf3');
    assert.equal(withHistory.puzzle.line[1].san, 'Nc6');

    const promotionFen = '8/P6k/8/8/8/8/8/7K w - - 0 1';
    const fallback = await fetchDailyPuzzle({
        fetchImpl: async () =>
            jsonResponse({
                puzzle: {
                    id: 'fallback1',
                    fen: promotionFen,
                    solution: ['a7a8q'],
                },
                game: { pgn },
            }),
    });
    assert.equal(fallback.game.initial_fen, promotionFen);
    assert.equal(fallback.game.fen, promotionFen);
    assert.deepEqual(fallback.game.moves, []);
    assert.equal(fallback.puzzle.line.length, 1);
    assert.equal(fallback.puzzle.line[0].san, 'a8=Q');
});

test('fetchDailyPuzzle tolerates unparseable game PGN when the puzzle FEN is valid', async () => {
    const promotionFen = '8/P6k/8/8/8/8/8/7K w - - 0 1';
    const result = await fetchDailyPuzzle({
        fetchImpl: async () =>
            jsonResponse({
                puzzle: {
                    id: 'badpgn1',
                    fen: promotionFen,
                    solution: ['a7a8q'],
                },
                game: { pgn: '[FEN "not a fen"]\n\n1. e4 *' },
            }),
    });
    assert.equal(result.game.initial_fen, promotionFen);
    assert.deepEqual(result.game.moves, []);
    assert.equal(result.puzzle.line[0].san, 'a8=Q');
});
