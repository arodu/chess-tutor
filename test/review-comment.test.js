import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewMoveComment } from '../resources/js/reviewComment.js';
import en from '../resources/js/locales/en/messages.js';

function t(key, params = {}) {
    const value = key.split('.').reduce((acc, part) => acc?.[part], en);
    assert.equal(typeof value, 'string', `missing locale key ${key}`);
    return value.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}

test('reviewMoveComment returns deterministic comments for every classification', () => {
    assert.equal(reviewMoveComment(null, t, 'en'), '');
    assert.equal(
        reviewMoveComment({ classification: 'best' }, t, 'en'),
        'Best move: it keeps the position evaluation.',
    );
    assert.equal(
        reviewMoveComment({ classification: 'excellent' }, t, 'en'),
        'Excellent move: it barely changes the evaluation.',
    );
    assert.equal(
        reviewMoveComment({ classification: 'good' }, t, 'en'),
        'Solid move: the position holds.',
    );
    assert.equal(
        reviewMoveComment(
            {
                classification: 'blunder',
                color: 'b',
                loss_pawns: 3.5,
                best_move: { san: 'Nf3' },
            },
            t,
            'en',
        ),
        'Careful: this move changes the game. Better was Nf3.',
    );
    assert.equal(
        reviewMoveComment({ classification: 'inaccuracy', color: 'w', loss_pawns: 1 }, t, 'en'),
        'Imprecise move: you missed a better option.',
    );
    assert.equal(reviewMoveComment({ classification: 'unknown' }, t, 'en'), '');
});
