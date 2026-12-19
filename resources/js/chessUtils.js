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
    let bandKey = 'expert';
    if (value <= 3) bandKey = 'beginner';
    else if (value <= 7) bandKey = 'easy';
    else if (value <= 11) bandKey = 'medium';
    else if (value <= 15) bandKey = 'hard';

    const elo = ENGINE_LEVEL_ELO[value];
    return {
        level: value,
        bandKey,
        elo,
        eloLabel: value === 20 ? `${elo}+` : String(elo),
    };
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

export function repetitionKey(fen) {
    const parts = String(fen ?? '').trim().split(/\s+/);
    if (parts.length < 4) return '';
    return parts.slice(0, 4).join(' ');
}

export function hasThreefoldRepetition(fens) {
    if (!Array.isArray(fens) || fens.length < 3) return false;
    const current = repetitionKey(fens[fens.length - 1]);
    if (!current) return false;
    let count = 0;
    for (const fen of fens) {
        if (repetitionKey(fen) === current) count += 1;
    }
    return count >= 3;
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

function pgnHeaderValue(value) {
    return String(value ?? '')
        .replace(/[\r\n]+/g, ' ')
        .replace(/"/g, "'")
        .trim();
}

const PGN_RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*']);

function pgnDate(metadata = {}) {
    const date = pgnHeaderValue(metadata.date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date.replace(/-/g, '.');
    const year = pgnHeaderValue(metadata.year);
    if (/^\d{4}$/.test(year)) return `${year}.??.??`;
    return '????.??.??';
}

export function buildPgn(initialFen, moves, metadata = null) {
    try {
        const chess = new Chess(initialFen || START_FEN);
        if (metadata && typeof metadata === 'object') {
            const setHeader = (key, value) => {
                const text = pgnHeaderValue(value);
                if (text) chess.header(key, text);
            };
            const result = PGN_RESULTS.has(metadata.result) ? metadata.result : '*';
            setHeader('Event', metadata.event || 'Chess Tutor');
            setHeader('Site', metadata.site || metadata.url || 'Chess Tutor');
            setHeader('Date', pgnDate(metadata));
            setHeader('Round', metadata.round || '?');
            setHeader('White', metadata.white || '?');
            setHeader('Black', metadata.black || '?');
            setHeader('Result', result);
            setHeader('WhiteElo', metadata.whiteElo);
            setHeader('BlackElo', metadata.blackElo);
            setHeader('ECO', metadata.eco);
            setHeader('Opening', metadata.opening);
            setHeader('TimeControl', metadata.timeControl);
            setHeader('Variant', metadata.variant);
            setHeader('Termination', metadata.termination);
        }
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

export function relativeTime(value, locale = 'en') {
    if (!value) return '';
    const date = new Date(value);
    const diff = (Date.now() - date.getTime()) / 1000;
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (diff < 60) return rtf.format(0, 'second');
    if (diff < 3600) return rtf.format(-Math.floor(diff / 60), 'minute');
    if (diff < 86400) return rtf.format(-Math.floor(diff / 3600), 'hour');
    if (diff < 86400 * 7) return rtf.format(-Math.floor(diff / 86400), 'day');
    return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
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
    best: 'bg-emerald-500/15 text-[var(--ok)] ring-emerald-500/30',
    excellent: 'bg-green-500/15 text-[var(--ok)] ring-green-500/30',
    good: 'bg-lime-500/15 text-[var(--ok)] ring-lime-500/30',
    inaccuracy: 'bg-amber-500/15 text-[var(--warn)] ring-amber-500/30',
    mistake: 'bg-orange-500/15 text-[var(--warn)] ring-orange-500/30',
    blunder: 'bg-red-500/15 text-[var(--danger)] ring-red-500/30',
};

/**
 * Checks whether a chess position "makes sense" (plausible/legal).
 * It does not block practice: it only returns a diagnostic for the UI.
 */
function minPawnCaptureMoves(files) {
    const count = files.length;
    if (!count) return 0;
    const memo = new Map();
    const solve = (index, minStart) => {
        if (index === count) return 0;
        const key = `${index}:${minStart}`;
        if (memo.has(key)) return memo.get(key);
        let best = Infinity;
        const maxStart = 8 - (count - index);
        for (let start = minStart; start <= maxStart; start++) {
            const cost = Math.abs(files[index] - start) + solve(index + 1, start + 1);
            if (cost < best) best = cost;
        }
        memo.set(key, best);
        return best;
    };
    return solve(0, 0);
}

export function evaluatePosition(fen, t) {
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
    const colorName = (color) => t(color === 'w' ? 'position.colorWhite' : 'position.colorBlack');
    const colorMasc = (color) => t(color === 'w' ? 'position.colorWhiteM' : 'position.colorBlackM');
    const colorFem = (color) => t(color === 'w' ? 'position.colorWhiteF' : 'position.colorBlackF');
    const promoText = (n) => t(n === 1 ? 'position.promoOne' : 'position.promoMany', { count: n });
    const pawnText = (n) => t(n === 1 ? 'position.pawnOne' : 'position.pawnMany', { count: n });

    if (counts.w.k !== 1 || counts.b.k !== 1) {
        errors.push(t('position.errorKings', { white: counts.w.k, black: counts.b.k }));
    }

    for (const color of ['w', 'b']) {
        const c = counts[color];
        if (c.p > 8) {
            errors.push(t('position.errorPawnsMax', { count: c.p, color: colorMasc(color) }));
        }

        const total = c.k + c.q + c.r + c.b + c.n + c.p;
        if (total > 16) {
            errors.push(t('position.errorPiecesMax', { count: total, color: colorName(color) }));
        }

        const reqQ = Math.max(0, c.q - 1);
        const reqR = Math.max(0, c.r - 2);
        const reqN = Math.max(0, c.n - 2);
        const reqBLight = Math.max(0, bishopColors[color].light - 1);
        const reqBDark = Math.max(0, bishopColors[color].dark - 1);
        const reqB = reqBLight + reqBDark;
        const required = reqQ + reqR + reqN + reqB;
        const missingPawns = Math.max(0, 8 - c.p);

        const opponent = color === 'w' ? 'b' : 'w';
        const opponentTotal = Object.values(counts[opponent]).reduce((sum, value) => sum + value, 0);
        const pawnFiles = pieces
            .filter((piece) => piece.color === color && piece.type === 'p')
            .map((piece) => piece.fileIdx)
            .sort((a, b) => a - b);
        const requiredPawnCaptures = minPawnCaptureMoves(pawnFiles);
        const availableCaptures = Math.max(0, 16 - opponentTotal);
        if (requiredPawnCaptures > availableCaptures) {
            errors.push(
                t('position.errorPawnStructure', {
                    color: colorFem(color),
                    required: requiredPawnCaptures,
                    available: availableCaptures,
                }),
            );
        }

        if (required > missingPawns) {
            const excess = [];
            if (reqQ > 0) excess.push(t('position.queens', { count: c.q }));
            if (reqR > 0) excess.push(t('position.rooks', { count: c.r }));
            if (reqN > 0) excess.push(t('position.knights', { count: c.n }));
            if (reqB > 0) {
                const light = bishopColors[color].light;
                const dark = bishopColors[color].dark;
                const detail = [];
                if (light > 1) detail.push(t('position.bishopLight', { count: light }));
                if (dark > 1) detail.push(t('position.bishopDark', { count: dark }));
                excess.push(
                    t('position.bishops', {
                        count: c.b,
                        detail: detail.join(` ${t('position.and')} `),
                    }),
                );
            }
            const missingText =
                missingPawns === 0
                    ? t('position.missingNone')
                    : missingPawns === 1
                      ? t('position.missingOne')
                      : t('position.missingMany', { count: missingPawns });

            errors.push(
                t('position.errorMaterial', {
                    color: colorFem(color),
                    excess: excess.join(', '),
                    promotions: promoText(required),
                    missing: missingText,
                }),
            );
        } else if (required > 0) {
            if (reqQ > 0) {
                warnings.push(
                    t('position.warnQueens', {
                        count: c.q,
                        color: colorFem(color),
                        promotions: promoText(reqQ),
                        pawns: pawnText(missingPawns),
                    }),
                );
            }
            if (reqR > 0) {
                warnings.push(
                    t('position.warnRooks', {
                        count: c.r,
                        color: colorFem(color),
                        promotions: promoText(reqR),
                    }),
                );
            }
            if (reqN > 0) {
                warnings.push(
                    t('position.warnKnights', {
                        count: c.n,
                        color: colorMasc(color),
                        promotions: promoText(reqN),
                    }),
                );
            }
            if (reqBLight > 0) {
                warnings.push(
                    t('position.warnBishopsLight', {
                        count: bishopColors[color].light,
                        color: colorMasc(color),
                    }),
                );
            }
            if (reqBDark > 0) {
                warnings.push(
                    t('position.warnBishopsDark', {
                        count: bishopColors[color].dark,
                        color: colorMasc(color),
                    }),
                );
            }
        }
    }

    if (badPawns.length > 0) {
        errors.push(t('position.errorBadPawns', { squares: badPawns.join(', ') }));
    }

    const whiteKing = pieces.find((p) => p.color === 'w' && p.type === 'k');
    const blackKing = pieces.find((p) => p.color === 'b' && p.type === 'k');
    let kingsAdjacent = false;

    if (whiteKing && blackKing) {
        const df = Math.abs(whiteKing.fileIdx - blackKing.fileIdx);
        const dr = Math.abs(whiteKing.rank - blackKing.rank);
        if (df <= 1 && dr <= 1) {
            kingsAdjacent = true;
            errors.push(t('position.errorKingsAdjacent'));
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
                    t('position.errorKingInCheck', {
                        other: colorFem(otherColor),
                        turn: colorFem(turn),
                    }),
                );
            }
        } catch {
            // If chess.js cannot parse the position, earlier checks already report it.
        }
    }

    if (errors.length > 0) {
        return {
            status: 'invalid',
            title: t('position.invalid'),
            details: [...errors, ...warnings],
        };
    }
    if (warnings.length > 0) {
        return { status: 'warning', title: t('position.warning'), details: warnings };
    }
    return { status: 'ok', title: t('position.ok'), details: [] };
}

const PIECE_KEYS = { p: 'p', n: 'n', b: 'b', r: 'r', q: 'q', k: 'k' };

/** Converts English SAN notation (Nf3, Qxd4, Bb5) to Spanish notation (Cf3, Dxd4, Ab5). */
export function localizedSan(san, lang = 'en') {
    if (!san) return '';
    if (lang !== 'es') return san;
    if (san.startsWith('O-O')) return san;

    const map = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };
    let out = san.replace(/^[KQRBN]/, (ch) => map[ch] || ch);
    out = out.replace(/=([QRBN])/g, (_, ch) => `=${map[ch]}`);
    return out;
}

/** Describes a chess.js move in plain language: "Knight g1 → f3". */
export function describeMove(move, t) {
    const san = move.san || '';
    if (san.startsWith('O-O-O')) return t('move.castleLong');
    if (san.startsWith('O-O')) return t('move.castleShort');

    const piece = t(`pieces.${PIECE_KEYS[move.piece] || 'unknown'}`);
    let text = `${piece} ${move.from} → ${move.to}`;
    if (move.promotion) {
        const promoPiece = t(`pieces.${PIECE_KEYS[move.promotion] || 'unknown'}`).toLowerCase();
        text += t('move.promotes', { piece: promoPiece });
    }
    if (move.captured) {
        const capturedPiece = t(`pieces.${PIECE_KEYS[move.captured] || 'unknown'}`).toLowerCase();
        text += t('move.captures', { piece: capturedPiece });
    }
    if (san.includes('#')) text += t('move.checkmate');
    else if (san.includes('+')) text += t('move.check');

    return text;
}

/**
 * Walks a UCI line from a FEN and returns plain-language descriptions and localized SAN.
 */
export function describeLine(fen, pv, limit = 6, t, lang = 'en') {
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
                plain: describeMove(move, t),
                san: localizedSan(move.san, lang),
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
export function describeEval(evalWhite, turn = 'w', t) {
    if (!evalWhite) return '';
    if (evalWhite.type === 'mate') {
        const value = evalWhite.value;
        if (value === 0) {
            return t(turn === 'w' ? 'eval.checkmateBlack' : 'eval.checkmateWhite');
        }
        return value > 0
            ? t('eval.mateWhite', { value })
            : t('eval.mateBlack', { value: Math.abs(value) });
    }
    const pawns = evalWhite.value / 100;
    const abs = Math.abs(pawns);
    if (abs < 0.4) return t('eval.balanced');
    const side = pawns > 0 ? 'White' : 'Black';
    if (abs < 1) return t('eval.slight' + side);
    if (abs < 3) return t('eval.advantage' + side);
    return t('eval.decisive' + side);
}
