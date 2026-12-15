import * as ChessHelper from './chess.js';
import { AppError } from './errors.js';
import { t } from './i18n.js';
import { mergeMetadata, metadataFromHeaders, moveEntryFromHistory, parsePgn } from './metadata.js';

const USER_AGENT = 'chess-tutor/1.0 (+https://github.com/arodu/chess-tutor)';
const PUZZLE_URL = 'https://lichess.org/api/puzzle/daily';

export async function fetchDailyPuzzle({ lang = 'en', fetchImpl = globalThis.fetch } = {}) {
    let response;
    try {
        response = await fetchImpl(PUZZLE_URL, {
            headers: {
                Accept: 'application/json',
                'User-Agent': USER_AGENT,
            },
            signal: AbortSignal.timeout(15000),
        });
    } catch {
        throw new AppError(t(lang, 'error.puzzle_unavailable'), { status: 502 });
    }

    if (!response.ok) {
        throw new AppError(t(lang, 'error.puzzle_failed', { status: response.status }), {
            status: 502,
        });
    }

    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new AppError(t(lang, 'error.puzzle_invalid'), { status: 502 });
    }

    const puzzle = payload?.puzzle;
    const gameInfo = payload?.game;
    const solution = Array.isArray(puzzle?.solution) ? puzzle.solution : [];
    const puzzleFen = ChessHelper.normalizeFen(puzzle?.fen);

    if (!puzzle?.id || !puzzleFen || !solution.length || solution.some((uci) => typeof uci !== 'string')) {
        throw new AppError(t(lang, 'error.puzzle_invalid'), { status: 502 });
    }

    let initialFen = ChessHelper.START_FEN;
    let moves = [];
    let headerMeta = {};
    let gamePgn = null;

    if (typeof gameInfo?.pgn === 'string' && gameInfo.pgn.trim()) {
        try {
            const parsed = parsePgn(gameInfo.pgn);
            if (parsed.history.length) {
                initialFen =
                    ChessHelper.normalizeFen(parsed.history[0].before) || ChessHelper.START_FEN;
                moves = parsed.history.map((move, index) =>
                    moveEntryFromHistory(move, index, `puzzle-game-${puzzle.id}`),
                );
                headerMeta = metadataFromHeaders(parsed.headers);
                gamePgn = gameInfo.pgn;
            }
        } catch {
            moves = [];
            initialFen = puzzleFen;
        }
    }

    let startFen = moves.length ? moves[moves.length - 1].fen_after : puzzleFen;
    let line = [];
    let currentFen = startFen;

    const applySolution = (fromFen) => {
        const built = [];
        let fen = fromFen;
        for (let index = 0; index < solution.length; index += 1) {
            const applied = ChessHelper.applyUci(fen, solution[index]);
            if (!applied) return null;
            built.push({
                uid: `puzzle-line-${puzzle.id}-${index}`,
                san: applied.san,
                uci: applied.uci,
                from: applied.from,
                to: applied.to,
                promotion: applied.promotion || null,
                description: null,
                color: applied.color,
                fen_after: applied.fen_after,
                fen_before: fen,
            });
            fen = applied.fen_after;
        }
        return { built, fen };
    };

    let appliedLine = applySolution(startFen);
    if (!appliedLine) {
        // The PGN move history may have a slightly different FEN clock/rights representation.
        // Fall back to the puzzle FEN as the starting position.
        moves = [];
        initialFen = puzzleFen;
        startFen = puzzleFen;
        appliedLine = applySolution(puzzleFen);
    }
    if (!appliedLine) {
        throw new AppError(t(lang, 'error.puzzle_invalid'), { status: 502 });
    }
    line = appliedLine.built;
    currentFen = appliedLine.fen;

    const playerColor = startFen.split(' ')[1] === 'b' ? 'black' : 'white';

    const players = Array.isArray(gameInfo?.players) ? gameInfo.players : [];
    const whitePlayer = players.find((player) => player?.color === 'white') || {};
    const blackPlayer = players.find((player) => player?.color === 'black') || {};
    const metadata = mergeMetadata(headerMeta, {
        platform: 'lichess',
        url: gameInfo?.id ? `https://lichess.org/${gameInfo.id}` : null,
        gameId: typeof gameInfo?.id === 'string' ? gameInfo.id : null,
        white: whitePlayer.name || whitePlayer.id || null,
        black: blackPlayer.name || blackPlayer.id || null,
        whiteElo: whitePlayer.rating ?? null,
        blackElo: blackPlayer.rating ?? null,
        timeControl: typeof gameInfo?.clock === 'string' ? gameInfo.clock : null,
        timeClass: gameInfo?.perf?.key || null,
        rated: typeof gameInfo?.rated === 'boolean' ? gameInfo.rated : null,
    });

    const game = {
        id: null,
        title: t(lang, 'puzzle.game_title'),
        source: 'puzzle',
        mode: 'study',
        initial_fen: initialFen,
        fen: startFen,
        moves,
        variations: [],
        pgn: gamePgn,
        orientation: playerColor,
        engine_level: 5,
        metadata,
        messages: [],
    };

    const result = {
        id: String(puzzle.id),
        source: 'lichess',
        rating: Number.isFinite(Number(puzzle.rating)) ? Number(puzzle.rating) : null,
        plays: Number.isFinite(Number(puzzle.plays)) ? Number(puzzle.plays) : null,
        themes: Array.isArray(puzzle.themes) ? puzzle.themes.map(String) : [],
        url: `https://lichess.org/training/${puzzle.id}`,
        player_color: playerColor,
        line,
        solution,
        final_fen: currentFen,
    };

    return { game, puzzle: result };
}
