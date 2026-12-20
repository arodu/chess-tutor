export const REVIEW_BEST_ARROW_COLOR = '#22c55e';
export const REVIEW_PLAYED_ARROW_COLOR = '#ef4444';

const PLAYED_ARROW_COLORS = {
    best: '#22c55e',
    excellent: '#22c55e',
    good: '#84cc16',
    inaccuracy: '#f59e0b',
    mistake: '#ef4444',
    blunder: '#ef4444',
};

function arrowFromUci(uci, color, label) {
    if (typeof uci !== 'string' || uci.length < 4) return null;
    const arrow = {
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        color,
    };
    if (label) arrow.label = label;
    return arrow;
}

function sameUci(a, b) {
    return typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
}

export function reviewPlayedArrowColor(classification) {
    return PLAYED_ARROW_COLORS[classification] || REVIEW_PLAYED_ARROW_COLOR;
}

export function reviewMoveArrows(move) {
    if (!move) return [];
    const bestUci = move.best_move?.uci;
    const playedUci = typeof move.uci === 'string' ? move.uci : null;
    const best = arrowFromUci(bestUci, REVIEW_BEST_ARROW_COLOR, '1');
    const sameAsBest = Boolean(best && playedUci && sameUci(bestUci, playedUci));
    const arrows = [];
    if (!sameAsBest) {
        const played = arrowFromUci(
            playedUci,
            reviewPlayedArrowColor(move.classification),
        );
        if (played) arrows.push(played);
    }
    if (best) arrows.push(best);
    return arrows;
}
