import test from 'node:test';
import assert from 'node:assert/strict';
import {
    REVIEW_PLAYBACK_SPEEDS,
    isReviewKeyMove,
    reviewPlaybackStep,
} from '../resources/js/reviewPlayback.js';

test('isReviewKeyMove identifies inaccuracies, mistakes and blunders', () => {
    assert.equal(isReviewKeyMove(null), false);
    for (const classification of ['best', 'excellent', 'good']) {
        assert.equal(isReviewKeyMove({ classification }), false, classification);
    }
    for (const classification of ['inaccuracy', 'mistake', 'blunder']) {
        assert.equal(isReviewKeyMove({ classification }), true, classification);
    }
});

test('reviewPlaybackStep advances through moves, flags key stops and finishes at the end', () => {
    const analysis = {
        moves: [
            { ply: 1, san: 'e4', classification: 'best' },
            { ply: 2, san: 'e5', classification: 'inaccuracy' },
            { ply: 3, san: 'Nf3', classification: 'good' },
            { ply: 4, san: 'Qh5', classification: 'blunder' },
        ],
    };

    assert.deepEqual(reviewPlaybackStep(analysis, 0), {
        nextPly: 1,
        finished: false,
        key: false,
    });
    assert.deepEqual(reviewPlaybackStep(analysis, 1), {
        nextPly: 2,
        finished: false,
        key: true,
    });
    assert.deepEqual(reviewPlaybackStep(analysis, 2), {
        nextPly: 3,
        finished: false,
        key: false,
    });
    assert.deepEqual(reviewPlaybackStep(analysis, 3), {
        nextPly: 4,
        finished: true,
        key: true,
    });
    assert.deepEqual(reviewPlaybackStep(analysis, 4), {
        nextPly: 4,
        finished: true,
        key: false,
    });
    assert.deepEqual(reviewPlaybackStep({ moves: [] }, 0), {
        nextPly: 0,
        finished: true,
        key: false,
    });
    assert.deepEqual(reviewPlaybackStep(null, 0), {
        nextPly: 0,
        finished: true,
        key: false,
    });
});

test('review playback exposes two speed presets', () => {
    assert.deepEqual(REVIEW_PLAYBACK_SPEEDS, { normal: 800, fast: 350 });
});
