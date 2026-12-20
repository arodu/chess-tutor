export const REVIEW_KEY_CLASSIFICATIONS = ['inaccuracy', 'mistake', 'blunder'];

export const REVIEW_PLAYBACK_SPEEDS = {
    normal: 800,
    fast: 350,
};

export function isReviewKeyMove(move) {
    return Boolean(move && REVIEW_KEY_CLASSIFICATIONS.includes(move.classification));
}

export function reviewPlaybackStep(analysis, currentPly) {
    const moves = Array.isArray(analysis?.moves) ? analysis.moves : [];
    const total = moves.length;
    const current = Math.max(0, Math.min(Number(currentPly) || 0, total));
    if (total === 0 || current >= total) {
        return { nextPly: current, finished: true, key: false };
    }
    const nextPly = current + 1;
    return {
        nextPly,
        finished: nextPly >= total,
        key: isReviewKeyMove(moves[nextPly - 1]),
    };
}
