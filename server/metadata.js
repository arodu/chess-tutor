import { Chess } from 'chess.js';

const PLACEHOLDERS = new Set(['', '?', '??', '???', '????', '-', '????.??.??']);

export function cleanText(value) {
    if (value === null || value === undefined) return null;
    const text = String(value).trim();
    if (!text || PLACEHOLDERS.has(text) || /^\?+$/.test(text)) return null;
    return text;
}

export function cleanInt(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number) : null;
}

export function cleanNumber(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

export function cleanResult(value) {
    const text = cleanText(value);
    if (!text || text === '*') return null;
    return text;
}

export function normalizeDate(value) {
    const text = cleanText(value);
    if (!text) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
    const match = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(text);
    if (!match) return null;
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${match[1]}-${match[2]}-${match[3]}`;
}

export function dateFromEpochMs(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return null;
    const date = new Date(number);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString().slice(0, 10);
}

export function dateFromEpochSeconds(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) return null;
    return dateFromEpochMs(number * 1000);
}

export function mergeMetadata(...parts) {
    const out = {};
    for (const part of parts) {
        if (!part || typeof part !== 'object' || Array.isArray(part)) continue;
        for (const [key, value] of Object.entries(part)) {
            if (value === undefined || value === null) continue;
            if (typeof value === 'string' && value.trim() === '') continue;
            out[key] = value;
        }
    }
    return out;
}

export function metadataFromHeaders(headers = {}) {
    const meta = {};
    const set = (key, value) => {
        if (value !== null && value !== undefined && value !== '') meta[key] = value;
    };

    set('white', cleanText(headers.White));
    set('black', cleanText(headers.Black));
    set('whiteElo', cleanInt(headers.WhiteElo));
    set('blackElo', cleanInt(headers.BlackElo));
    set('result', cleanResult(headers.Result));
    set('date', normalizeDate(headers.UTCDate || headers.Date));
    set('event', cleanText(headers.Event));
    set('site', cleanText(headers.Site));
    set('round', cleanText(headers.Round));
    set('timeControl', cleanText(headers.TimeControl));
    set('variant', cleanText(headers.Variant));
    set('eco', cleanText(headers.ECO));
    set('opening', cleanText(headers.Opening));
    set('termination', cleanText(headers.Termination));

    const site = cleanText(headers.Site);
    if (site && /^https?:\/\//i.test(site)) set('url', site);
    const gameId = cleanText(headers.GameId);
    if (gameId) set('gameId', gameId);
    return meta;
}

export function parsePgn(pgn) {
    const chess = new Chess();
    chess.loadPgn(String(pgn ?? ''));
    return {
        headers: chess.header(),
        history: chess.history({ verbose: true }),
        finalFen: chess.fen(),
    };
}

export function moveEntryFromHistory(move, index, prefix) {
    return {
        uid: `${prefix}-${index}`,
        san: move.san,
        uci: `${move.from}${move.to}${move.promotion || ''}`,
        from: move.from,
        to: move.to,
        promotion: move.promotion || null,
        description: null,
        color: move.color,
        fen_after: move.after,
    };
}
