import { Chess } from 'chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Approximate Elo for each Stockfish Skill Level (0-20).
 * Stockfish does not expose an official Elo for Skill Level; these values are
 * estimates to help pick a difficulty (level 20 is full strength).
 */
export const ENGINE_LEVEL_ELO = [600, 750, 900, 1050, 1200, 1350, 1500, 1650, 1800, 1950, 2100, 2250, 2400, 2500, 2600, 2700, 2780, 2850, 2920, 3000, 3200];

export function engineLevelInfo(level) {
    const raw = Number(level);
    const value = Number.isFinite(raw) ? Math.max(0, Math.min(20, Math.round(raw))) : 5;
    let label = 'Experto';
    if (value <= 3) label = 'Principiante';
    else if (value <= 7) label = 'Fácil';
    else if (value <= 11) label = 'Medio';
    else if (value <= 15) label = 'Difícil';

    const elo = ENGINE_LEVEL_ELO[value];
    return {
        level: value,
        label,
        elo,
        eloLabel: value === 20 ? `${elo}+` : String(elo),
    };
}

export function engineLevelLabel(level) {
    const info = engineLevelInfo(level);
    return `${info.label} · nivel ${info.level} · ≈ ${info.eloLabel} Elo`;
}

export function engineLevelShortLabel(level) {
    const info = engineLevelInfo(level);
    return `nivel ${info.level} (≈ ${info.eloLabel} Elo)`;
}

export function normalizeFenInput(fen) {
    const raw = (fen || '').trim();
    if (!raw) return null;

    let parts = raw.split(/\s+/);
    if (parts.length === 1) parts = [parts[0], 'w', '-', '-', '0', '1'];
    else if (parts.length === 2) parts = [parts[0], parts[1], '-', '-', '0', '1'];
    else if (parts.length === 3) parts = [parts[0], parts[1], parts[2], '-', '0', '1'];
    else if (parts.length === 4) parts = [parts[0], parts[1], parts[2], parts[3], '0', '1'];
    else if (parts.length === 5) parts = [...parts, '1'];
    else if (parts.length > 6) parts = parts.slice(0, 6);

    const placement = parts[0] || '';
    const whiteKings = (placement.match(/K/g) || []).length;
    const blackKings = (placement.match(/k/g) || []).length;
    if (whiteKings !== 1 || blackKings !== 1) {
        return null;
    }

    try {
        return new Chess(parts.join(' ')).fen();
    } catch {
        return null;
    }
}

export function pvToSan(fen, pv, limit = 10) {
    try {
        const chess = new Chess(fen);
        const out = [];
        for (const uci of (pv || []).slice(0, limit)) {
            const from = uci.slice(0, 2);
            const to = uci.slice(2, 4);
            const input = { from, to };
            if (uci.length > 4) input.promotion = uci[4];
            const move = chess.move(input);
            if (!move) break;
            out.push(move.san);
        }
        return out;
    } catch {
        return [];
    }
}

export function positionStatus(fen) {
    try {
        const chess = new Chess(fen);
        return {
            valid: true,
            turn: chess.turn(),
            inCheck: chess.isCheck(),
            checkmate: chess.isCheckmate(),
            stalemate: chess.isStalemate(),
            draw: chess.isDraw(),
            gameOver: chess.isGameOver(),
        };
    } catch {
        return {
            valid: false,
            turn: 'w',
            inCheck: false,
            checkmate: false,
            stalemate: false,
            draw: false,
            gameOver: false,
        };
    }
}

export function evalWhiteToPawns(evalWhite, turn) {
    if (!evalWhite) return 0;
    if (evalWhite.type === 'cp') {
        return evalWhite.value / 100;
    }
    const value = evalWhite.value;
    if (value === 0) {
        return turn === 'w' ? -10 : 10;
    }
    const magnitude = 10 - Math.min(Math.abs(value), 10) * 0.1;
    return value > 0 ? magnitude : -magnitude;
}

export function winProbWhite(evalWhite, turn) {
    const pawns = evalWhiteToPawns(evalWhite, turn);
    const clamped = Math.max(-8, Math.min(8, pawns));
    return 1 / (1 + Math.exp(-0.55 * clamped));
}

export function formatEval(evalWhite, turn) {
    if (!evalWhite) return '0.00';
    if (evalWhite.type === 'cp') {
        const pawns = evalWhite.value / 100;
        if (Math.abs(pawns) < 0.005) return '0.00';
        return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
    }
    const value = evalWhite.value;
    if (value === 0) return '#';
    return value > 0 ? `M${value}` : `-M${Math.abs(value)}`;
}

export function buildPgn(initialFen, moves) {
    try {
        const chess = new Chess(initialFen || START_FEN);
        for (const move of moves || []) {
            const input = { from: move.from, to: move.to };
            if (move.promotion) input.promotion = move.promotion;
            const applied = chess.move(input);
            if (!applied) return null;
        }
        return chess.pgn();
    } catch {
        return null;
    }
}

export function relativeTime(value) {
    if (!value) return '';
    const date = new Date(value);
    const diff = (Date.now() - date.getTime()) / 1000;
    if (diff < 60) return 'recién';
    if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
    if (diff < 86400 * 7) return `hace ${Math.floor(diff / 86400)} d`;
    return date.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const CANDIDATE_ARROW_COLORS = ['#22c55e', '#3b82f6', '#f59e0b'];

export const CLASSIFICATION_MARKS = {
    best: '★',
    excellent: '✓',
    good: '✓',
    inaccuracy: '?!',
    mistake: '?',
    blunder: '??',
};

export const CLASSIFICATION_ARROW_COLORS = {
    best: '#22c55e',
    excellent: '#22c55e',
    good: '#84cc16',
    inaccuracy: '#f59e0b',
    mistake: '#f97316',
    blunder: '#ef4444',
};

export const CLASSIFICATION_STYLES = {
    best: { label: 'Mejor jugada', classes: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
    excellent: { label: 'Excelente', classes: 'bg-green-500/15 text-green-300 ring-green-500/30' },
    good: { label: 'Buena', classes: 'bg-lime-500/15 text-lime-300 ring-lime-500/30' },
    inaccuracy: { label: 'Imprecisión', classes: 'bg-amber-500/15 text-amber-300 ring-amber-500/30' },
    mistake: { label: 'Error', classes: 'bg-orange-500/15 text-orange-300 ring-orange-500/30' },
    blunder: { label: 'Error grave', classes: 'bg-red-500/15 text-red-300 ring-red-500/30' },
};

/**
 * Checks whether a chess position "makes sense" (plausible/legal).
 * It does not block practice: it only returns a diagnostic for the UI.
 */
export function evaluatePosition(fen) {
    const raw = (fen || '').trim();
    const parts = raw ? raw.split(/\s+/) : [];
    const placement = parts[0] || '';
    const rows = placement.split('/');
    const pieces = [];

    if (rows.length === 8) {
        rows.forEach((row, rowIndex) => {
            let file = 0;
            const rank = 8 - rowIndex;
            for (const ch of row) {
                if (ch >= '1' && ch <= '8') {
                    file += Number(ch);
                } else {
                    const type = ch.toLowerCase();
                    if ('kqrbnp'.includes(type) && file < 8) {
                        const fileName = 'abcdefgh'[file];
                        pieces.push({
                            color: ch === ch.toUpperCase() ? 'w' : 'b',
                            type,
                            file: fileName,
                            fileIdx: file,
                            rank,
                            square: `${fileName}${rank}`,
                        });
                    }
                    file++;
                }
            }
        });
    }

    const emptyCounts = () => ({ k: 0, q: 0, r: 0, b: 0, n: 0, p: 0 });
    const counts = { w: emptyCounts(), b: emptyCounts() };
    const bishopColors = { w: { light: 0, dark: 0 }, b: { light: 0, dark: 0 } };
    const badPawns = [];

    for (const piece of pieces) {
        counts[piece.color][piece.type]++;
        if (piece.type === 'p' && (piece.rank === 1 || piece.rank === 8)) {
            badPawns.push(piece.square);
        }
        if (piece.type === 'b') {
            const isLight = (piece.fileIdx + piece.rank) % 2 === 0;
            bishopColors[piece.color][isLight ? 'light' : 'dark']++;
        }
    }

    const errors = [];
    const warnings = [];
    const colorName = (color) => (color === 'w' ? 'blancas' : 'negras');
    const colorMasc = (color) => (color === 'w' ? 'blancos' : 'negros');
    const promoText = (n) => (n === 1 ? '1 promoción' : `${n} promociones`);
    const pawnText = (n) => (n === 1 ? '1 peón' : `${n} peones`);

    if (counts.w.k !== 1 || counts.b.k !== 1) {
        errors.push(
            `Tiene que haber exactamente un rey por bando (hay ${counts.w.k} rey blanco y ${counts.b.k} rey negro).`,
        );
    }

    for (const color of ['w', 'b']) {
        const c = counts[color];
        if (c.p > 8) {
            errors.push(`Hay ${c.p} peones ${colorMasc(color)}: el máximo posible es 8.`);
        }

        const total = c.k + c.q + c.r + c.b + c.n + c.p;
        if (total > 16) {
            errors.push(`Hay ${total} piezas ${colorName(color)}: el máximo posible es 16.`);
        }

        const reqQ = Math.max(0, c.q - 1);
        const reqR = Math.max(0, c.r - 2);
        const reqN = Math.max(0, c.n - 2);
        const reqBLight = Math.max(0, bishopColors[color].light - 1);
        const reqBDark = Math.max(0, bishopColors[color].dark - 1);
        const reqB = reqBLight + reqBDark;
        const required = reqQ + reqR + reqN + reqB;
        const missingPawns = Math.max(0, 8 - c.p);

        if (required > missingPawns) {
            const excess = [];
            if (reqQ > 0) excess.push(`${c.q} damas`);
            if (reqR > 0) excess.push(`${c.r} torres`);
            if (reqN > 0) excess.push(`${c.n} caballos`);
            if (reqB > 0) {
                const light = bishopColors[color].light;
                const dark = bishopColors[color].dark;
                const detail = [];
                if (light > 1) detail.push(`${light} en casillas claras`);
                if (dark > 1) detail.push(`${dark} en casillas oscuras`);
                excess.push(`${c.b} alfiles (${detail.join(' y ')})`);
            }
            const missingText =
                missingPawns === 0
                    ? 'no falta ningún peón para promocionar'
                    : `solo ${missingPawns === 1 ? 'falta 1 peón' : `faltan ${missingPawns} peones`} para promocionar`;

            errors.push(
                `Material de las ${colorName(color)} imposible: ${excess.join(', ')} requiere ${promoText(required)}, pero ${missingText}.`,
            );
        } else if (required > 0) {
            if (reqQ > 0) {
                warnings.push(
                    `${c.q} damas ${colorName(color)}: posible solo con ${promoText(reqQ)} (${pawnText(missingPawns)} menos).`,
                );
            }
            if (reqR > 0) {
                warnings.push(`${c.r} torres ${colorName(color)}: posible solo con ${promoText(reqR)}.`);
            }
            if (reqN > 0) {
                warnings.push(`${c.n} caballos ${colorMasc(color)}: posible solo con ${promoText(reqN)}.`);
            }
            if (reqBLight > 0) {
                warnings.push(
                    `${bishopColors[color].light} alfiles ${colorMasc(color)} en casillas claras: uno tendría que ser promocionado.`,
                );
            }
            if (reqBDark > 0) {
                warnings.push(
                    `${bishopColors[color].dark} alfiles ${colorMasc(color)} en casillas oscuras: uno tendría que ser promocionado.`,
                );
            }
        }
    }

    if (badPawns.length > 0) {
        errors.push(
            `Hay peones en la primera o última fila (${badPawns.join(', ')}): no es una posición legal.`,
        );
    }

    const whiteKing = pieces.find((p) => p.color === 'w' && p.type === 'k');
    const blackKing = pieces.find((p) => p.color === 'b' && p.type === 'k');
    let kingsAdjacent = false;

    if (whiteKing && blackKing) {
        const df = Math.abs(whiteKing.fileIdx - blackKing.fileIdx);
        const dr = Math.abs(whiteKing.rank - blackKing.rank);
        if (df <= 1 && dr <= 1) {
            kingsAdjacent = true;
            errors.push('Los reyes están en casillas adyacentes: es imposible.');
        }
    }

    if (
        rows.length === 8 &&
        counts.w.k === 1 &&
        counts.b.k === 1 &&
        badPawns.length === 0 &&
        !kingsAdjacent &&
        parts.length >= 1
    ) {
        try {
            let fullParts = parts.slice(0, 6);
            if (fullParts.length === 1) fullParts = [fullParts[0], 'w', '-', '-', '0', '1'];
            else if (fullParts.length === 2) fullParts = [fullParts[0], fullParts[1], '-', '-', '0', '1'];
            else if (fullParts.length === 3) fullParts = [fullParts[0], fullParts[1], fullParts[2], '-', '0', '1'];
            else if (fullParts.length === 4) fullParts = [...fullParts, '0', '1'];
            else if (fullParts.length === 5) fullParts = [...fullParts, '1'];

            const turn = fullParts[1] === 'b' ? 'b' : 'w';
            // Structural validation of the piece placement
            // eslint-disable-next-line no-new
            new Chess(fullParts.join(' '));

            // The king of the side NOT to move cannot be in check.
            const flipped = [...fullParts];
            flipped[1] = turn === 'w' ? 'b' : 'w';
            const otherInCheck = new Chess(flipped.join(' ')).isCheck();
            if (otherInCheck) {
                const otherColor = turn === 'w' ? 'b' : 'w';
                errors.push(
                    `El rey de las ${colorName(otherColor)} está en jaque pero mueven las ${colorName(turn)}: la posición sería ilegal.`,
                );
            }
        } catch {
            // If chess.js cannot parse the position, earlier checks already report it.
        }
    }

    if (errors.length > 0) {
        return { status: 'invalid', title: 'Posición sin sentido', details: [...errors, ...warnings] };
    }
    if (warnings.length > 0) {
        return { status: 'warning', title: 'Posición posible, pero inusual', details: warnings };
    }
    return { status: 'ok', title: 'Posición con sentido', details: [] };
}

const PIECE_NAMES_ES = { p: 'Peón', n: 'Caballo', b: 'Alfil', r: 'Torre', q: 'Dama', k: 'Rey' };
const PIECE_LOWER_ES = { p: 'peón', n: 'caballo', b: 'alfil', r: 'torre', q: 'dama', k: 'rey' };

/** Converts English SAN notation (Nf3, Qxd4, Bb5) to Spanish notation (Cf3, Dxd4, Ab5). */
export function spanishSan(san) {
    if (!san) return '';
    if (san.startsWith('O-O')) return san;

    const map = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };
    let out = san.replace(/^[KQRBN]/, (ch) => map[ch] || ch);
    out = out.replace(/=([QRBN])/g, (_, ch) => `=${map[ch]}`);

    return out;
}

/** Describes a chess.js move in plain Spanish: "Caballo g1 → f3", "Peón e2 → e4". */
export function describeMove(move) {
    const san = move.san || '';
    if (san.startsWith('O-O-O')) return 'Enroque largo (rey y torre)';
    if (san.startsWith('O-O')) return 'Enroque corto (rey y torre)';

    const piece = PIECE_NAMES_ES[move.piece] || 'Pieza';
    let text = `${piece} ${move.from} → ${move.to}`;
    if (move.promotion) text += ` (corona ${PIECE_LOWER_ES[move.promotion] || 'dama'})`;
    if (move.captured) text += ` · captura ${PIECE_LOWER_ES[move.captured] || 'pieza'}`;
    if (san.includes('#')) text += ' · ¡jaque mate!';
    else if (san.includes('+')) text += ' · jaque';

    return text;
}

/**
 * Walks a UCI line from a FEN and returns plain-Spanish descriptions and Spanish SAN.
 */
export function describeLine(fen, pv, limit = 6) {
    const out = [];
    try {
        const chess = new Chess(fen);
        for (const uci of (pv || []).slice(0, limit)) {
            const from = uci.slice(0, 2);
            const to = uci.slice(2, 4);
            const input = { from, to };
            if (uci.length > 4) input.promotion = uci[4];
            const move = chess.move(input);
            if (!move) break;
            out.push({
                plain: describeMove(move),
                san: spanishSan(move.san),
                uci,
                from: move.from,
                to: move.to,
                color: move.color,
            });
        }
    } catch {
        // If the position cannot be parsed, return whatever was collected.
    }
    return out;
}

/** Plain-language phrase for an evaluation expressed from White's perspective. */
export function describeEval(evalWhite, turn = 'w') {
    if (!evalWhite) return '';
    if (evalWhite.type === 'mate') {
        const value = evalWhite.value;
        if (value === 0) {
            return turn === 'w' ? 'Jaque mate de las negras' : 'Jaque mate de las blancas';
        }
        return value > 0 ? `Mate para las blancas en ${value}` : `Mate para las negras en ${Math.abs(value)}`;
    }
    const pawns = evalWhite.value / 100;
    const abs = Math.abs(pawns);
    if (abs < 0.4) return 'Posición equilibrada';
    const side = pawns > 0 ? 'las blancas' : 'las negras';
    if (abs < 1) return `Ligera ventaja de ${side}`;
    if (abs < 3) return `Ventaja de ${side}`;
    return `Ventaja decisiva de ${side}`;
}
