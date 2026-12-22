import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { summarizeGameState } from '../server/gameState.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CHECKMATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const STALEMATE_FEN = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';

function gameWithMoves(sans) {
    const chess = new Chess();
    const moves = sans.map((san, index) => {
        const move = chess.move(san);
        return {
            uid: `m${index + 1}`,
            san: move.san,
            uci: `${move.from}${move.to}${move.promotion || ''}`,
            from: move.from,
            to: move.to,
            color: move.color,
            fen_after: chess.fen(),
        };
    });
    return { initial_fen: START_FEN, fen: chess.fen(), moves };
}

test('summarizeGameState classifies historical games first', () => {
    for (const source of ['pgn', 'lichess', 'chesscom', 'catalog', 'screenshot']) {
        assert.deepEqual(
            summarizeGameState({
                source,
                fen: START_FEN,
                metadata: { result: '1-0' },
            }),
            { state: 'historical', result: '1-0' },
        );
    }
    assert.deepEqual(
        summarizeGameState({ source: 'pgn', fen: CHECKMATE_FEN, metadata: {} }),
        { state: 'historical', result: '0-1' },
    );
});

test('summarizeGameState detects finished games from metadata and final positions', () => {
    assert.deepEqual(
        summarizeGameState({
            source: 'manual',
            fen: START_FEN,
            metadata: { result: '1-0' },
        }),
        { state: 'finished', result: '1-0' },
    );
    assert.deepEqual(
        summarizeGameState({ source: 'fen', fen: CHECKMATE_FEN, metadata: {} }),
        { state: 'finished', result: '0-1' },
    );
    assert.deepEqual(
        summarizeGameState({ source: 'fen', fen: STALEMATE_FEN, metadata: {} }),
        { state: 'finished', result: '1/2-1/2' },
    );
    assert.deepEqual(
        summarizeGameState({
            source: 'manual',
            fen: START_FEN,
            metadata: { gameEnd: 'resignation' },
        }),
        { state: 'finished', result: null },
    );
});

test('summarizeGameState detects threefold repetition as a finished draw', () => {
    const game = gameWithMoves(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']);
    assert.deepEqual(summarizeGameState({ source: 'manual', ...game, metadata: {} }), {
        state: 'finished',
        result: '1/2-1/2',
    });
});

test('summarizeGameState keeps ongoing local games active', () => {
    assert.deepEqual(
        summarizeGameState({ source: 'manual', fen: START_FEN, metadata: {} }),
        { state: 'active', result: null },
    );
    assert.deepEqual(
        summarizeGameState({ source: 'fen', fen: START_FEN, metadata: { result: '*' } }),
        { state: 'active', result: null },
    );
    const game = gameWithMoves(['e4', 'e5']);
    assert.deepEqual(summarizeGameState({ source: 'manual', ...game, metadata: {} }), {
        state: 'active',
        result: null,
    });
});
