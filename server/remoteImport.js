import { AppError } from './errors.js';
import { t } from './i18n.js';
import {
    cleanInt,
    cleanNumber,
    cleanText,
    dateFromEpochMs,
    dateFromEpochSeconds,
    mergeMetadata,
    metadataFromHeaders,
    parsePgn,
} from './metadata.js';

const USER_AGENT = 'chess-tutor/1.0 (+https://github.com/arodu/chess-tutor)';
const RESERVED_LICHESS_SEGMENTS = new Set([
    'training',
    'study',
    'api',
    'broadcast',
    'tv',
    'analysis',
    'games',
    'player',
    'forum',
    'blog',
    'paste',
    'editor',
    'practice',
    'learn',
    'features',
    'mobile',
]);

export function extractLichessGameId(input) {
    const value = String(input ?? '').trim();
    if (!value) return null;

    if (/^[A-Za-z0-9]{8}$/.test(value) && !RESERVED_LICHESS_SEGMENTS.has(value.toLowerCase())) {
        return value;
    }

    let url;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    if (!/(^|\.)lichess\.org$/i.test(url.hostname)) return null;

    const segments = url.pathname.split('/').filter(Boolean);
    let candidate = null;
    if (segments[0] === 'game' && segments[1] === 'export') candidate = segments[2];
    else candidate = segments[0];

    if (
        candidate &&
        /^[A-Za-z0-9]{8}$/.test(candidate) &&
        !RESERVED_LICHESS_SEGMENTS.has(candidate.toLowerCase())
    ) {
        return candidate;
    }
    return null;
}

async function fetchRemote(url, accept, fetchImpl, lang) {
    let response;
    try {
        response = await fetchImpl(url, {
            headers: {
                Accept: accept,
                'User-Agent': USER_AGENT,
            },
            signal: AbortSignal.timeout(15000),
        });
    } catch {
        throw new AppError(t(lang, 'error.remote_unavailable'), { status: 502 });
    }

    if (response.status === 404) {
        throw new AppError(t(lang, 'error.remote_not_found'), { status: 404 });
    }
    if (!response.ok) {
        throw new AppError(t(lang, 'error.remote_failed', { status: response.status }), {
            status: 502,
        });
    }

    try {
        return accept === 'application/json' ? await response.json() : await response.text();
    } catch {
        throw new AppError(t(lang, 'error.remote_invalid_response'), { status: 502 });
    }
}

function headersMetadata(pgn) {
    try {
        return metadataFromHeaders(parsePgn(pgn).headers);
    } catch {
        return {};
    }
}

function lichessPlayerName(player) {
    if (!player) return null;
    if (player.user?.name) return cleanText(player.user.name);
    if (player.name) return cleanText(player.name);
    if (player.aiLevel) return `Stockfish level ${player.aiLevel}`;
    return null;
}

function lichessMetadataFromJson(game) {
    const white = game?.players?.white;
    const black = game?.players?.black;
    return mergeMetadata({
        platform: 'lichess',
        url: game?.id ? `https://lichess.org/${game.id}` : null,
        gameId: cleanText(game?.id),
        white: lichessPlayerName(white),
        black: lichessPlayerName(black),
        whiteElo: cleanInt(white?.rating),
        blackElo: cleanInt(black?.rating),
        date: dateFromEpochMs(game?.lastMoveAt ?? game?.createdAt),
        rated: typeof game?.rated === 'boolean' ? game.rated : null,
        timeClass: cleanText(game?.speed ?? game?.perf),
        variant: cleanText(game?.variant),
        opening: cleanText(game?.opening?.name),
        eco: cleanText(game?.opening?.eco),
        timeControl: game?.clock
            ? `${game.clock.initial}+${game.clock.increment ?? 0}`
            : null,
        termination: cleanText(game?.status),
    });
}

function buildLichessGame(pgn, gameInfo) {
    const headerMeta = headersMetadata(pgn);
    const jsonMeta = lichessMetadataFromJson(gameInfo);
    return {
        pgn,
        metadata: mergeMetadata(headerMeta, jsonMeta),
    };
}

async function importLichessGame(input, fetchImpl, lang) {
    const id = extractLichessGameId(input);
    if (!id) {
        throw new AppError(t(lang, 'validation.invalid_game_url'), {
            status: 422,
            field: 'input',
        });
    }

    const url = `https://lichess.org/game/export/${id}?clocks=false&evals=false`;
    const [pgn, gameInfo] = await Promise.all([
        fetchRemote(url, 'application/x-chess-pgn', fetchImpl, lang),
        fetchRemote(url, 'application/json', fetchImpl, lang),
    ]);

    if (typeof pgn !== 'string' || !pgn.trim()) {
        throw new AppError(t(lang, 'error.remote_invalid_response'), { status: 502 });
    }
    try {
        parsePgn(pgn);
    } catch {
        throw new AppError(t(lang, 'error.remote_invalid_response'), { status: 502 });
    }
    return [buildLichessGame(pgn, gameInfo)];
}

async function importLichessUser({ username, count, fetchImpl, lang }) {
    const params = new URLSearchParams({
        max: String(count),
        pgnInJson: 'true',
        opening: 'true',
        clocks: 'false',
        evals: 'false',
    });
    const url = `https://lichess.org/api/games/user/${encodeURIComponent(username)}?${params.toString()}`;
    const text = await fetchRemote(url, 'application/x-ndjson', fetchImpl, lang);
    if (typeof text !== 'string' || !text.trim()) {
        throw new AppError(t(lang, 'error.remote_no_games'), { status: 404 });
    }

    const games = [];
    for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let parsed;
        try {
            parsed = JSON.parse(trimmed);
        } catch {
            continue;
        }
        if (typeof parsed?.pgn !== 'string' || !parsed.pgn.trim()) continue;
        try {
            parsePgn(parsed.pgn);
            games.push(buildLichessGame(parsed.pgn, parsed));
        } catch {
            // Skip games that cannot be parsed.
        }
    }

    if (!games.length) {
        throw new AppError(t(lang, 'error.remote_no_games'), { status: 404 });
    }
    return games.slice(0, count);
}

function chessComMetadataFromJson(game) {
    const url = cleanText(game?.url);
    let gameId = null;
    if (url) {
        const parts = url.split('/').filter(Boolean);
        gameId = parts[parts.length - 1] || null;
    }
    return mergeMetadata({
        platform: 'chesscom',
        url,
        gameId,
        white: cleanText(game?.white?.username),
        black: cleanText(game?.black?.username),
        whiteElo: cleanInt(game?.white?.rating),
        blackElo: cleanInt(game?.black?.rating),
        date: dateFromEpochSeconds(game?.end_time ?? game?.start_time),
        rated: typeof game?.rated === 'boolean' ? game.rated : null,
        timeControl: cleanText(game?.time_control),
        timeClass: cleanText(game?.time_class),
        variant: cleanText(game?.rules),
        whiteAccuracy: cleanNumber(game?.accuracies?.white),
        blackAccuracy: cleanNumber(game?.accuracies?.black),
        tournament: cleanText(game?.tournament),
        match: cleanText(game?.match),
    });
}

async function importChessComMonth({ username, year, month, count, fetchImpl, lang }) {
    const mm = String(month).padStart(2, '0');
    const url = `https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/${year}/${mm}`;
    const data = await fetchRemote(url, 'application/json', fetchImpl, lang);
    const rawGames = Array.isArray(data?.games) ? data.games : [];
    if (!rawGames.length) {
        throw new AppError(t(lang, 'error.remote_no_games'), { status: 404 });
    }

    const selected = rawGames.slice(-count).reverse();
    const games = [];
    for (const raw of selected) {
        if (typeof raw?.pgn !== 'string' || !raw.pgn.trim()) continue;
        let headerMeta;
        try {
            headerMeta = metadataFromHeaders(parsePgn(raw.pgn).headers);
        } catch {
            continue;
        }
        const jsonMeta = chessComMetadataFromJson(raw);
        games.push({
            pgn: raw.pgn,
            metadata: mergeMetadata(headerMeta, jsonMeta),
        });
    }

    if (!games.length) {
        throw new AppError(t(lang, 'error.remote_no_games'), { status: 404 });
    }
    return games;
}

export async function importRemoteGames(options) {
    const {
        platform,
        mode,
        username = '',
        count = 10,
        year,
        month,
        input = '',
        lang = 'en',
        fetchImpl = globalThis.fetch,
    } = options;

    if (platform === 'lichess') {
        if (mode === 'game') {
            return importLichessGame(input, fetchImpl, lang);
        }
        return importLichessUser({ username, count, fetchImpl, lang });
    }

    if (platform === 'chesscom') {
        return importChessComMonth({ username, year, month, count, fetchImpl, lang });
    }

    throw new AppError(t(lang, 'validation.invalid_platform'), {
        status: 422,
        field: 'platform',
    });
}
