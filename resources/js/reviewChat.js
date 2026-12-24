export function buildReviewMoveContext({
    moves = [],
    viewIndex = 0,
    initialFen = '',
    reviewAnalysis = null,
    canReview = false,
    isViewingHistory = false,
    isPuzzle = false,
} = {}) {
    if (isPuzzle || !Array.isArray(moves) || viewIndex <= 0) return null;
    if (!isViewingHistory && !canReview) return null;
    const index = Math.min(Number(viewIndex) || 0, moves.length);
    const move = moves[index - 1];
    if (!move) return null;
    const entry = reviewAnalysis?.moves?.[index - 1] || null;
    const san = String(move.san ?? entry?.san ?? '').trim();
    if (!san) return null;
    const color = move.color || entry?.color || (index % 2 === 1 ? 'w' : 'b');
    const rawUci = String(
        move.uci ?? `${move.from ?? ''}${move.to ?? ''}${move.promotion ?? ''}`,
    ).trim();
    const uci = rawUci || entry?.uci || null;
    const previousFen =
        index > 1 ? moves[index - 2]?.fen_after || initialFen : initialFen;
    return {
        ply: index,
        san,
        uci,
        color,
        classification: entry?.classification || null,
        best_move_san: entry?.best_move?.san || null,
        best_move_uci: entry?.best_move?.uci || null,
        loss_pawns: entry?.loss_pawns ?? null,
        fen_before: previousFen || null,
    };
}
