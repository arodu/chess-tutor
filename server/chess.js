import { Chess } from 'chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function validateFen(fen) {
    if (typeof fen !== 'string') return 'FEN inválido.';

    const placement = fen.split(' ')[0] || '';
    const whiteKings = (placement.match(/K/g) || []).length;
    const blackKings = (placement.match(/k/g) || []).length;
    if (whiteKings !== 1 || blackKings !== 1) {
        return 'La posición debe tener exactamente un rey blanco y un rey negro.';
    }

    try {
        void new Chess(fen);
    } catch (error) {
        return `FEN inválido: ${error.message}`;
    }

    return null;
}

/**
 * Accepts incomplete FEN strings (pieces only, pieces + turn, etc.) and fills in
 * defaults before validating them.
 */
export function normalizeFen(input) {
    const raw = String(input ?? '').trim();
    if (raw === '') return null;

    let parts = raw.replace(/\s+/g, ' ').split(' ');
    if (parts.length === 1) parts = [parts[0], 'w', '-', '-', '0', '1'];
    else if (parts.length === 2) parts = [parts[0], parts[1], '-', '-', '0', '1'];
    else if (parts.length === 3) parts = [parts[0], parts[1], parts[2], '-', '0', '1'];
    else if (parts.length === 4) parts = [parts[0], parts[1], parts[2], parts[3], '0', '1'];
    else if (parts.length === 5) parts = [...parts, '1'];
    else if (parts.length > 6) parts = parts.slice(0, 6);

    parts[1] = String(parts[1]).toLowerCase() === 'b' ? 'b' : 'w';
    if (parts[2] === '') parts[2] = '-';
    if (parts[3] === '') parts[3] = '-';
    if (!/^\d+$/.test(String(parts[4]))) parts[4] = '0';
    if (!/^\d+$/.test(String(parts[5])) || Number(parts[5]) < 1) parts[5] = '1';

    const candidate = parts.join(' ');
    if (validateFen(candidate) !== null) return null;

    return new Chess(candidate).fen();
}

export function turn(fen) {
    return fen.split(' ')[1] || 'w';
}

export function status(fen) {
    const chess = new Chess(fen);

    return {
        turn: chess.turn(),
        in_check: chess.isCheck(),
        checkmate: chess.isCheckmate(),
        stalemate: chess.isStalemate(),
        draw: chess.isDraw(),
        game_over: chess.isGameOver(),
    };
}

function moveToArray(move) {
    const promotion = move.promotion ? String(move.promotion).toLowerCase() : null;

    return {
        san: move.san,
        from: move.from,
        to: move.to,
        uci: `${move.from}${move.to}${promotion ?? ''}`,
        promotion,
    };
}

export function legalMoves(fen) {
    const chess = new Chess(fen);
    return chess.moves({ verbose: true }).map(moveToArray);
}

/**
 * Applies a UCI move to a position and returns the resulting move data.
 */
export function applyUci(fen, uci) {
    if (typeof uci !== 'string' || uci.length < 4) return null;

    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4].toLowerCase() : null;

    const chess = new Chess(fen);
    const color = chess.turn();
    const candidates = chess.moves({ verbose: true });

    let chosen = null;
    for (const move of candidates) {
        if (move.from !== from || move.to !== to) continue;
        if (move.promotion != null && String(move.promotion).toLowerCase() !== (promotion ?? 'q')) continue;
        chosen = move;
        break;
    }

    if (!chosen) return null;

    const input = { from: chosen.from, to: chosen.to };
    if (chosen.promotion) input.promotion = chosen.promotion;

    let applied;
    try {
        applied = chess.move(input);
    } catch {
        return null;
    }
    if (!applied) return null;

    const data = moveToArray(applied);
    data.fen_after = chess.fen();
    data.color = color;

    return data;
}

export function pvToSan(fen, pv, limit = 12) {
    const chess = new Chess(fen);
    const san = [];

    for (const uci of (pv || []).slice(0, limit)) {
        const from = uci.slice(0, 2);
        const to = uci.slice(2, 4);
        const promotion = uci.length > 4 ? uci[4].toLowerCase() : null;
        const input = { from, to };
        if (promotion) input.promotion = promotion;

        let move;
        try {
            move = chess.move(input);
        } catch {
            break;
        }
        if (!move) break;
        san.push(move.san);
    }

    return san;
}
