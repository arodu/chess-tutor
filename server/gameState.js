import { Chess } from 'chess.js';

const HISTORICAL_SOURCES = new Set(['pgn', 'lichess', 'chesscom', 'catalog', 'screenshot']);
const FINISHED_RESULTS = new Set(['1-0', '0-1', '1/2-1/2']);
const LOCAL_END_VALUES = new Set(['resignation', 'agreement', 'threefold']);

function metadataOf(game) {
    const metadata = game?.metadata;
    return metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
}

function repetitionKey(fen) {
    const parts = String(fen ?? '').trim().split(/\s+/);
    if (parts.length < 4) return '';
    return parts.slice(0, 4).join(' ');
}

function hasThreefoldRepetition(game) {
    const moves = Array.isArray(game?.moves) ? game.moves : [];
    const fens = [];
    if (typeof game?.initial_fen === 'string' && game.initial_fen) {
        fens.push(game.initial_fen);
    }
    for (const move of moves) {
        if (typeof move?.fen_after === 'string' && move.fen_after) fens.push(move.fen_after);
    }
    if (fens.length < 3) return false;
    const current = repetitionKey(fens[fens.length - 1]);
    if (!current) return false;
    return fens.filter((fen) => repetitionKey(fen) === current).length >= 3;
}

function resultFromFinalPosition(game) {
    const moves = Array.isArray(game?.moves) ? game.moves : [];
    const lastMove = moves.length ? moves[moves.length - 1] : null;
    const fen =
        (typeof game?.fen === 'string' && game.fen) ||
        (typeof lastMove?.fen_after === 'string' && lastMove.fen_after) ||
        '';
    let chess = null;
    try {
        if (fen) chess = new Chess(fen);
    } catch {
        chess = null;
    }
    if (chess && chess.isGameOver()) {
        if (chess.isCheckmate()) return chess.turn() === 'w' ? '0-1' : '1-0';
        return '1/2-1/2';
    }
    if (hasThreefoldRepetition(game)) return '1/2-1/2';
    return null;
}

/**
 * Classifies a stored game for the games list and derives a result when the
 * game ended on the board without metadata.result being persisted.
 */
export function summarizeGameState(game = {}) {
    const metadata = metadataOf(game);
    const metaResult = String(metadata.result ?? '').trim();
    const result = FINISHED_RESULTS.has(metaResult) ? metaResult : resultFromFinalPosition(game);
    const localEnd =
        LOCAL_END_VALUES.has(metadata.gameEnd) || LOCAL_END_VALUES.has(metadata.termination);
    const historical = HISTORICAL_SOURCES.has(game?.source);

    if (historical) {
        return { state: 'historical', result: result ?? null };
    }
    if (result || localEnd) {
        return { state: 'finished', result: result ?? null };
    }
    return { state: 'active', result: null };
}
