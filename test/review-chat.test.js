import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReviewMoveContext } from '../resources/js/reviewChat.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FEN_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const FEN_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';

test('buildReviewMoveContext describes the reviewed move instead of the next turn', () => {
    const moves = [
        { san: 'e4', uci: 'e2e4', color: 'w', fen_after: FEN_E4 },
        { san: 'e5', uci: 'e7e5', color: 'b', fen_after: FEN_E5 },
    ];
    const reviewAnalysis = {
        moves: [
            {
                color: 'w',
                san: 'e4',
                classification: 'inaccuracy',
                loss_pawns: 0.42,
                best_move: { san: 'd4', uci: 'd2d4' },
            },
        ],
    };
    const context = buildReviewMoveContext({
        moves,
        viewIndex: 1,
        initialFen: START_FEN,
        reviewAnalysis,
        canReview: true,
        isViewingHistory: true,
    });
    assert.deepEqual(context, {
        ply: 1,
        san: 'e4',
        uci: 'e2e4',
        color: 'w',
        classification: 'inaccuracy',
        best_move_san: 'd4',
        best_move_uci: 'd2d4',
        loss_pawns: 0.42,
        fen_before: START_FEN,
    });
});

test('buildReviewMoveContext only applies to past positions or reviewable games', () => {
    const moves = [
        { san: 'e4', uci: 'e2e4', color: 'w', fen_after: FEN_E4 },
        { san: 'e5', uci: 'e7e5', color: 'b', fen_after: FEN_E5 },
    ];
    assert.equal(
        buildReviewMoveContext({
            moves,
            viewIndex: 2,
            initialFen: START_FEN,
            canReview: false,
            isViewingHistory: false,
        }),
        null,
    );
    assert.equal(buildReviewMoveContext({ moves, viewIndex: 0, initialFen: START_FEN, canReview: true }), null);
    assert.equal(
        buildReviewMoveContext({ moves, viewIndex: 1, initialFen: START_FEN, canReview: true, isPuzzle: true }),
        null,
    );
    const finished = buildReviewMoveContext({
        moves,
        viewIndex: 2,
        initialFen: START_FEN,
        canReview: true,
        isViewingHistory: false,
    });
    assert.equal(finished.san, 'e5');
    assert.equal(finished.color, 'b');
    assert.equal(finished.fen_before, FEN_E4);
});
