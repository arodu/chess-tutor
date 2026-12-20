import test from 'node:test';
import assert from 'node:assert/strict';
import {
    REVIEW_BEST_ARROW_COLOR,
    REVIEW_PLAYED_ARROW_COLOR,
    reviewMoveArrows,
    reviewPlayedArrowColor,
} from '../resources/js/reviewArrows.js';

test('reviewPlayedArrowColor follows the move classification palette', () => {
    assert.equal(reviewPlayedArrowColor('inaccuracy'), '#f59e0b');
    assert.equal(reviewPlayedArrowColor('mistake'), '#ef4444');
    assert.equal(reviewPlayedArrowColor('blunder'), '#ef4444');
    assert.equal(reviewPlayedArrowColor('good'), '#84cc16');
    assert.equal(reviewPlayedArrowColor('unknown'), REVIEW_PLAYED_ARROW_COLOR);
});

test('reviewMoveArrows shows played move colored by classification and best in green', () => {
    assert.deepEqual(
        reviewMoveArrows({
            uci: 'g1f3',
            classification: 'inaccuracy',
            best_move: { uci: 'd2d4', san: 'd4' },
        }),
        [
            { from: 'g1', to: 'f3', color: '#f59e0b' },
            { from: 'd2', to: 'd4', color: REVIEW_BEST_ARROW_COLOR, label: '1' },
        ],
    );
    assert.deepEqual(
        reviewMoveArrows({
            uci: 'g1f3',
            classification: 'mistake',
            best_move: { uci: 'd2d4', san: 'd4' },
        }),
        [
            { from: 'g1', to: 'f3', color: '#ef4444' },
            { from: 'd2', to: 'd4', color: REVIEW_BEST_ARROW_COLOR, label: '1' },
        ],
    );
});

test('reviewMoveArrows shows only the green arrow when played move is best', () => {
    assert.deepEqual(
        reviewMoveArrows({
            uci: 'd2d4',
            classification: 'best',
            best_move: { uci: 'd2d4', san: 'd4' },
        }),
        [{ from: 'd2', to: 'd4', color: REVIEW_BEST_ARROW_COLOR, label: '1' }],
    );
});

test('reviewMoveArrows falls back to the played move when there is no best move', () => {
    assert.deepEqual(reviewMoveArrows({ uci: 'e2e4', classification: 'blunder', best_move: null }), [
        { from: 'e2', to: 'e4', color: '#ef4444' },
    ]);
    assert.deepEqual(reviewMoveArrows(null), []);
});
