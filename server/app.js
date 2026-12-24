import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { loadConfig } from './config.js';
import { ChessDb } from './db.js';
import { Stockfish } from './stockfish.js';
import { LlmClient } from './llm.js';
import { TutorService } from './tutor.js';
import { ScreenshotImporter } from './screenshot.js';
import { seedCatalogIfEmpty } from './catalog.js';
import { extractLichessGameId, importRemoteGames } from './remoteImport.js';
import { summarizeGameState } from './gameState.js';
import { fetchDailyPuzzle } from './puzzles.js';
import * as ChessHelper from './chess.js';
import { AppError, NotFoundError } from './errors.js';
import { AuthManager } from './auth.js';
import { normalizeLanguage, t } from './i18n.js';

function asyncHandler(handler) {
    return (req, res, next) => {
        Promise.resolve(handler(req, res, next)).catch(next);
    };
}

function validationResponse(res, field, message, lang = 'en') {
    const resolved = t(lang, message);
    res.status(422).json({
        message: resolved,
        errors: { [field]: [resolved] },
    });
}

function looksInteger(value) {
    return typeof value === 'number'
        ? Number.isInteger(value)
        : typeof value === 'string' && /^-?\d+$/.test(value.trim());
}

function parseIntegerField(value, { min = -Infinity, max = Infinity, lang = 'en' } = {}) {
    if (!looksInteger(value)) return { ok: false, message: t(lang, 'validation.integer') };
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) {
        return { ok: false, message: t(lang, 'validation.range', { min, max }) };
    }
    return { ok: true, value: number };
}

function validateStringField(value, { max = null, required = false, lang = 'en' } = {}) {
    if (value === undefined || value === null) {
        if (required) return { ok: false, message: t(lang, 'validation.required') };
        return { ok: true, value: undefined };
    }
    if (typeof value !== 'string') return { ok: false, message: t(lang, 'validation.string') };
    if (required && value.trim() === '') {
        return { ok: false, message: t(lang, 'validation.required') };
    }
    if (max !== null && value.length > max) {
        return { ok: false, message: t(lang, 'validation.max', { max }) };
    }
    return { ok: true, value };
}

function validateMetadataField(value, lang = 'en') {
    if (value === null || value === undefined) return { ok: true, value: {} };
    if (typeof value !== 'object' || Array.isArray(value)) {
        return { ok: false, message: t(lang, 'validation.invalid_metadata') };
    }
    let serialized;
    try {
        serialized = JSON.stringify(value);
    } catch {
        return { ok: false, message: t(lang, 'validation.invalid_metadata') };
    }
    if (serialized.length > 20000) {
        return { ok: false, message: t(lang, 'validation.metadata_too_large') };
    }
    return { ok: true, value };
}

function validateMoveHistoryField(value, lang = 'en') {
    if (value === undefined || value === null) return { ok: true, value: null };
    if (!Array.isArray(value) || value.some((move) => typeof move !== 'string')) {
        return { ok: false, message: t(lang, 'validation.invalid_move_history') };
    }
    return { ok: true, value: value.slice(-16).map((move) => move.slice(0, 40)) };
}

const REVIEW_CLASSIFICATIONS = new Set([
    'best',
    'excellent',
    'good',
    'inaccuracy',
    'mistake',
    'blunder',
]);

function validateReviewMoveField(value, lang = 'en') {
    if (value === undefined || value === null) return { ok: true, value: null };
    const invalid = { ok: false, message: t(lang, 'validation.invalid_review_move') };
    if (typeof value !== 'object' || Array.isArray(value)) return invalid;
    if (value.color !== 'w' && value.color !== 'b') return invalid;

    const sanCheck = validateStringField(value.san, { max: 24, required: true, lang });
    if (!sanCheck.ok) return invalid;
    const uciCheck = validateStringField(value.uci, { max: 8, lang });
    const bestSanCheck = validateStringField(value.best_move_san, { max: 24, lang });
    const bestUciCheck = validateStringField(value.best_move_uci, { max: 8, lang });
    if (!uciCheck.ok || !bestSanCheck.ok || !bestUciCheck.ok) return invalid;

    let fenBefore = null;
    if (value.fen_before !== undefined && value.fen_before !== null && value.fen_before !== '') {
        const fenCheck = validateStringField(value.fen_before, { max: 120, lang });
        if (!fenCheck.ok) return invalid;
        fenBefore = ChessHelper.normalizeFen(fenCheck.value);
        if (fenBefore === null) return invalid;
    }

    let ply = null;
    if (value.ply !== undefined && value.ply !== null) {
        const plyCheck = parseIntegerField(value.ply, { min: 1, max: 1000, lang });
        if (!plyCheck.ok) return invalid;
        ply = plyCheck.value;
    }

    let loss = null;
    if (value.loss_pawns !== undefined && value.loss_pawns !== null) {
        const numeric = Number(value.loss_pawns);
        if (Number.isFinite(numeric) && numeric >= 0 && numeric <= 100) {
            loss = Math.round(numeric * 100) / 100;
        }
    }

    return {
        ok: true,
        value: {
            san: sanCheck.value.trim(),
            uci: uciCheck.value?.trim() || null,
            color: value.color,
            classification: REVIEW_CLASSIFICATIONS.has(value.classification)
                ? value.classification
                : null,
            best_move_san: bestSanCheck.value?.trim() || null,
            best_move_uci: bestUciCheck.value?.trim() || null,
            loss_pawns: loss,
            fen_before: fenBefore,
            ply,
        },
    };
}

function sanitizeUserSettings(body, lang = 'en') {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { ok: false, message: 'validation.invalid_settings' };
    }
    const invalid = { ok: false, message: 'validation.invalid_settings' };
    const value = {};

    if (body.theme !== undefined) {
        if (!['light', 'dark'].includes(body.theme)) return invalid;
        value.theme = body.theme;
    }
    for (const key of ['design', 'boardTheme', 'pieceSet', 'language']) {
        if (body[key] === undefined) continue;
        if (
            typeof body[key] !== 'string' ||
            body[key].length < 1 ||
            body[key].length > 64 ||
            !/^[A-Za-z0-9_-]+$/.test(body[key])
        ) {
            return invalid;
        }
        value[key] = body[key];
    }
    if (body.defaultEngineLevel !== undefined) {
        const level = Number(body.defaultEngineLevel);
        if (!Number.isInteger(level) || level < 0 || level > 20) return invalid;
        value.defaultEngineLevel = level;
    }
    if (body.quickMode !== undefined) {
        if (!['engine', 'study'].includes(body.quickMode)) return invalid;
        value.quickMode = body.quickMode;
    }
    if (body.quickColor !== undefined) {
        if (!['white', 'black', 'random'].includes(body.quickColor)) return invalid;
        value.quickColor = body.quickColor;
    }
    for (const key of ['explainMoves', 'soundEnabled', 'linkBoardToTheme']) {
        if (body[key] === undefined) continue;
        if (typeof body[key] !== 'boolean') return invalid;
        value[key] = body[key];
    }
    if (body.playerName !== undefined) {
        if (typeof body.playerName !== 'string' || body.playerName.length > 100) return invalid;
        value.playerName = body.playerName.trim().slice(0, 40);
    }
    if (JSON.stringify(value).length > 4000) return invalid;
    return { ok: true, value };
}

function defaultGameTitle(lang = 'en', now = new Date()) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${t(lang, 'game.default_title')} ${pad(now.getUTCDate())}/${pad(now.getUTCMonth() + 1)}/${now.getUTCFullYear()} ${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}`;
}

export function createApp(options = {}) {
    const config = options.config ?? loadConfig();
    const db = options.db ?? new ChessDb(config.dbPath);
    const stockfish = options.stockfish ?? new Stockfish(config);
    const baseLlm = options.llm ?? new LlmClient(config);
    const fetchImpl = options.fetch ?? globalThis.fetch;

    if (options.seedCatalog !== false) {
        const seeded = seedCatalogIfEmpty(db);
        if (!seeded.skipped && seeded.created > 0) {
            console.log(`[chess-tutor] seeded historical catalog with ${seeded.created} games`);
        }
    }

    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '2mb' }));

    const auth = new AuthManager({ db, config, fetchImpl });

    app.use((req, _res, next) => {
        req.lang = normalizeLanguage(
            req.get('X-App-Language') || req.get('Accept-Language') || 'en',
        );
        next();
    });

    app.use('/api', asyncHandler(async (req, _res, next) => {
        const result = await auth.authenticate(req);
        req.user = result.user;
        req.authSessionHash = result.sessionTokenHash;
        next();
    }));

    function ownerScope(req) {
        if (auth.mode === 'none') return undefined;
        return req.user ? req.user.id : -1;
    }

    function currentUserId(req) {
        if (auth.mode === 'none') return null;
        return req.user ? req.user.id : null;
    }

    function requestTutor() {
        return new TutorService(stockfish, baseLlm, config);
    }

    function requestImporter() {
        return new ScreenshotImporter(baseLlm, config);
    }

    const analysisProgress = new Map();

    const uploadMiddleware = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: 10 * 1024 * 1024, files: 1, fieldSize: 1024 * 1024 },
    }).single('image');

    const allowedImageTypes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

    app.use('/api', (_req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    app.get('/up', (_req, res) => {
        res.json({ ok: true });
    });

    app.get('/api/health', (req, res) => {
        const llm = baseLlm;
        res.json({
            engine_available: stockfish.available(),
            llm_available: llm.textAvailable(),
            vision_available: llm.visionAvailable(),
        });
    });

    auth.mountRoutes(app);

    app.use('/api', (req, res, next) => {
        if (!auth.protectsApi || req.user) return next();
        res.status(401).json({ code: 'auth_required', message: t(req.lang, 'auth.required') });
    });

    app.use('/api/users', (req, res) => {
        throw new AppError(t(req.lang, 'auth.users_disabled'), { status: 403 });
    });

    app.get('/api/settings', (req, res) => {
        if (!req.user) throw new NotFoundError(t(req.lang, 'error.not_found'));
        res.json({ settings: db.getUserSettings(req.user.id) });
    });

    app.put('/api/settings', (req, res) => {
        if (!req.user) throw new NotFoundError(t(req.lang, 'error.not_found'));
        const check = sanitizeUserSettings(req.body, req.lang);
        if (!check.ok) return validationResponse(res, 'settings', check.message, req.lang);
        const saved = db.saveUserSettings(req.user.id, check.value);
        res.json({ settings: saved });
    });

    app.get('/api/games', (req, res) => {
        const scope = ownerScope(req);
        const tutor = requestTutor();
        const games = db.listGames(scope).map((summary) => {
            const game = db.getGame(summary.id, scope);
            const cached = db.getGameAnalysis(summary.id);
            const hasAnalysis = Boolean(
                game && cached && cached.fingerprint === tutor.gameFingerprint(game),
            );
            const { state, result } = summarizeGameState(game || summary);
            return { ...summary, state, result, has_analysis: hasAnalysis };
        });
        res.json(games);
    });

    app.post('/api/games', (req, res) => {
        const lang = req.lang;
        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

        const titleCheck = validateStringField(body.title, { max: 120, lang });
        if (!titleCheck.ok) return validationResponse(res, 'title', titleCheck.message, lang);

        let source = 'manual';
        if (body.source !== undefined && body.source !== null) {
            if (
                !['manual', 'screenshot', 'fen', 'pgn', 'lichess', 'chesscom', 'catalog'].includes(
                    body.source,
                )
            ) {
                return validationResponse(res, 'source', 'validation.invalid_source', lang);
            }
            source = body.source;
        }

        let mode = 'study';
        if (body.mode !== undefined && body.mode !== null) {
            if (!['study', 'engine'].includes(body.mode)) {
                return validationResponse(res, 'mode', 'validation.invalid_mode', lang);
            }
            mode = body.mode;
        }

        const initialFenCheck = validateStringField(body.initial_fen, { max: 120, lang });
        if (!initialFenCheck.ok) {
            return validationResponse(res, 'initial_fen', initialFenCheck.message, lang);
        }
        const fen = ChessHelper.normalizeFen(initialFenCheck.value ?? ChessHelper.START_FEN);
        if (fen === null) {
            return validationResponse(res, 'initial_fen', 'validation.invalid_initial_fen', lang);
        }

        let orientation = 'white';
        if (body.orientation !== undefined && body.orientation !== null) {
            if (!['white', 'black'].includes(body.orientation)) {
                return validationResponse(res, 'orientation', 'validation.invalid_orientation', lang);
            }
            orientation = body.orientation;
        }

        let engineLevel = 5;
        if (body.engine_level !== undefined && body.engine_level !== null) {
            const levelCheck = parseIntegerField(body.engine_level, { min: 0, max: 20, lang });
            if (!levelCheck.ok) return validationResponse(res, 'engine_level', levelCheck.message, lang);
            engineLevel = levelCheck.value;
        }

        let moves = [];
        if (body.moves !== undefined && body.moves !== null) {
            if (!Array.isArray(body.moves)) {
                return validationResponse(res, 'moves', 'validation.invalid_moves', lang);
            }
            moves = body.moves;
        }

        let variations = [];
        if (body.variations !== undefined && body.variations !== null) {
            if (!Array.isArray(body.variations)) {
                return validationResponse(res, 'variations', 'validation.invalid_variations', lang);
            }
            variations = body.variations;
        }

        let pgn = null;
        if (body.pgn !== undefined && body.pgn !== null) {
            if (typeof body.pgn !== 'string') {
                return validationResponse(res, 'pgn', 'validation.invalid_pgn', lang);
            }
            pgn = body.pgn;
        }

        let metadata = {};
        if (body.metadata !== undefined && body.metadata !== null) {
            const metadataCheck = validateMetadataField(body.metadata, lang);
            if (!metadataCheck.ok) {
                return validationResponse(res, 'metadata', metadataCheck.message, lang);
            }
            metadata = metadataCheck.value;
        }

        const lastMove = moves.length ? moves[moves.length - 1] : null;
        const lastFen =
            lastMove && typeof lastMove.fen_after === 'string'
                ? ChessHelper.normalizeFen(lastMove.fen_after)
                : null;
        const finalFen = lastFen ?? fen;

        const title = String(titleCheck.value ?? '').trim() || defaultGameTitle(lang);

        const game = db.createGame({
            userId: currentUserId(req),
            title,
            source,
            mode,
            initial_fen: fen,
            fen: finalFen,
            moves,
            variations,
            metadata,
            pgn,
            orientation,
            engine_level: engineLevel,
        });

        res.status(201).json(game);
    });

    app.post(
        '/api/games/:id/chat',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const gameId = Number(req.params.id);
            const game = Number.isInteger(gameId) ? db.getGame(gameId, ownerScope(req)) : null;
            if (!game) throw new NotFoundError(t(lang, 'error.game_not_found'));

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const messageCheck = validateStringField(body.message, {
                max: 2000,
                required: true,
                lang,
            });
            if (!messageCheck.ok) return validationResponse(res, 'message', messageCheck.message, lang);

            const fenCheck = validateStringField(body.fen, { max: 120, lang });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message, lang);

            const fen = ChessHelper.normalizeFen(fenCheck.value ?? game.fen);
            if (fen === null) return validationResponse(res, 'fen', 'validation.invalid_fen', lang);

            const message = messageCheck.value.trim();
            if (message === '') {
                return res.status(422).json({ message: t(lang, 'error.chat_empty') });
            }

            const moveHistoryCheck = validateMoveHistoryField(body.move_history, lang);
            if (!moveHistoryCheck.ok) {
                return validationResponse(res, 'move_history', moveHistoryCheck.message, lang);
            }
            const reviewMoveCheck = validateReviewMoveField(body.review_move, lang);
            if (!reviewMoveCheck.ok) {
                return validationResponse(res, 'review_move', reviewMoveCheck.message, lang);
            }

            const history = db
                .listMessages(game.id)
                .map((entry) => ({ role: entry.role, content: entry.content }));

            const userMessage = db.addMessage(game.id, 'user', message, fen);
            const moveHistory =
                moveHistoryCheck.value ?? (game.moves || []).map((move) => String(move?.san ?? ''));
            const context = { move_history: moveHistory };
            if (reviewMoveCheck.value) context.review_move = reviewMoveCheck.value;

            let result;
            try {
                result = await requestTutor().chat(fen, message, history, context, lang);
            } catch (error) {
                db.deleteMessage(userMessage.id);
                throw error;
            }

            const assistantMessage = db.addMessage(game.id, 'assistant', result.content, fen);

            res.json({
                user_message: userMessage,
                assistant_message: assistantMessage,
                source: result.source,
                analysis: result.analysis ?? null,
            });
        }),
    );

    app.get('/api/games/:id', (req, res) => {
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId, ownerScope(req)) : null;
        if (!game) throw new NotFoundError(t(req.lang, 'error.game_not_found'));
        res.json({ ...game, messages: db.listMessages(game.id) });
    });

    app.get('/api/games/:id/analysis', (req, res) => {
        const lang = req.lang;
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId, ownerScope(req)) : null;
        if (!game) throw new NotFoundError(t(lang, 'error.game_not_found'));

        const fingerprint = requestTutor().gameFingerprint(game);
        const cached = db.getGameAnalysis(game.id);
        const valid = cached && cached.fingerprint === fingerprint;
        res.json({
            analysis: valid ? cached.analysis : null,
            cached: Boolean(valid),
        });
    });

    app.get('/api/games/:id/analysis/progress', (req, res) => {
        const lang = req.lang;
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId, ownerScope(req)) : null;
        if (!game) throw new NotFoundError(t(lang, 'error.game_not_found'));
        const progress = analysisProgress.get(game.id) || null;
        res.json({ active: Boolean(progress), progress });
    });

    app.post(
        '/api/games/:id/analysis',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const gameId = Number(req.params.id);
            const game = Number.isInteger(gameId) ? db.getGame(gameId, ownerScope(req)) : null;
            if (!game) throw new NotFoundError(t(lang, 'error.game_not_found'));
            if (!Array.isArray(game.moves) || game.moves.length === 0) {
                return validationResponse(res, 'moves', 'validation.no_moves', lang);
            }

            const tutor = requestTutor();
            const fingerprint = tutor.gameFingerprint(game);
            const cached = db.getGameAnalysis(game.id);
            if (cached && cached.fingerprint === fingerprint) {
                res.json({ analysis: cached.analysis, cached: true });
                return;
            }

            const startedAt = Date.now();
            const total = game.moves.length + 1;
            analysisProgress.set(game.id, {
                gameId: game.id,
                stage: 'stockfish',
                current: 0,
                total,
                percent: 0,
                startedAt,
                updatedAt: startedAt,
            });
            try {
                const analysis = await tutor.analyzeGame(game, lang, (update) => {
                    analysisProgress.set(game.id, {
                        gameId: game.id,
                        ...update,
                        startedAt,
                        updatedAt: Date.now(),
                    });
                });
                db.saveGameAnalysis(game.id, analysis.fingerprint, analysis);
                res.json({ analysis, cached: false });
            } finally {
                analysisProgress.delete(game.id);
            }
        }),
    );

    app.patch('/api/games/:id', (req, res) => {
        const lang = req.lang;
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId, ownerScope(req)) : null;
        if (!game) throw new NotFoundError(t(lang, 'error.game_not_found'));

        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
        const fields = {};

        if (Object.prototype.hasOwnProperty.call(body, 'title')) {
            const titleCheck = validateStringField(body.title, { max: 120, lang });
            if (!titleCheck.ok) return validationResponse(res, 'title', titleCheck.message, lang);
            fields.title = String(titleCheck.value).trim() || game.title;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'fen')) {
            const fenCheck = validateStringField(body.fen, { max: 120, required: true, lang });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message, lang);
            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) {
                const message = t(lang, 'validation.invalid_fen');
                return res.status(422).json({ message, errors: { fen: [message] } });
            }
            fields.fen = fen;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'moves')) {
            if (!Array.isArray(body.moves)) {
                return validationResponse(res, 'moves', 'validation.invalid_moves', lang);
            }
            fields.moves = body.moves;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'variations')) {
            if (!Array.isArray(body.variations)) {
                return validationResponse(res, 'variations', 'validation.invalid_variations', lang);
            }
            fields.variations = body.variations;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'metadata')) {
            const metadataCheck = validateMetadataField(body.metadata, lang);
            if (!metadataCheck.ok) {
                return validationResponse(res, 'metadata', metadataCheck.message, lang);
            }
            fields.metadata = metadataCheck.value;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'pgn')) {
            if (body.pgn !== null && typeof body.pgn !== 'string') {
                return validationResponse(res, 'pgn', 'validation.invalid_pgn', lang);
            }
            fields.pgn = body.pgn;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'orientation')) {
            if (!['white', 'black'].includes(body.orientation)) {
                return validationResponse(res, 'orientation', 'validation.invalid_orientation', lang);
            }
            fields.orientation = body.orientation;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'engine_level')) {
            const levelCheck = parseIntegerField(body.engine_level, { min: 0, max: 20, lang });
            if (!levelCheck.ok) return validationResponse(res, 'engine_level', levelCheck.message, lang);
            fields.engine_level = levelCheck.value;
        }

        const updated = db.updateGame(game.id, fields, ownerScope(req));
        res.json({ ...updated, messages: db.listMessages(game.id) });
    });

    app.delete('/api/games/:id', (req, res) => {
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId, ownerScope(req)) : null;
        if (!game) throw new NotFoundError(t(req.lang, 'error.game_not_found'));
        db.deleteGame(game.id, ownerScope(req));
        res.status(204).end();
    });

    app.post(
        '/api/analyze',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true, lang });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message, lang);

            let depth = null;
            if (body.depth !== undefined && body.depth !== null) {
                const depthCheck = parseIntegerField(body.depth, { min: 4, max: 20, lang });
                if (!depthCheck.ok) return validationResponse(res, 'depth', depthCheck.message, lang);
                depth = depthCheck.value;
            }

            let multipv = 3;
            if (body.multipv !== undefined && body.multipv !== null) {
                const multipvCheck = parseIntegerField(body.multipv, { min: 1, max: 5, lang });
                if (!multipvCheck.ok) return validationResponse(res, 'multipv', multipvCheck.message, lang);
                multipv = multipvCheck.value;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'validation.invalid_fen', lang);

            const analysis = await requestTutor().analyze(fen, depth, multipv, lang);
            res.json(analysis);
        }),
    );

    app.post(
        '/api/tutor/hint',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true, lang });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message, lang);

            let level = 1;
            if (body.level !== undefined && body.level !== null) {
                const levelCheck = parseIntegerField(body.level, { min: 1, max: 3, lang });
                if (!levelCheck.ok) return validationResponse(res, 'level', levelCheck.message, lang);
                level = levelCheck.value;
            }

            let moveHistory = [];
            if (body.move_history !== undefined && body.move_history !== null) {
                if (
                    !Array.isArray(body.move_history) ||
                    body.move_history.some((move) => typeof move !== 'string')
                ) {
                    return validationResponse(res, 'move_history', 'validation.invalid_move_history', lang);
                }
                moveHistory = body.move_history;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'validation.invalid_fen', lang);

            const hint = await requestTutor().hint(fen, level, { move_history: moveHistory }, lang);
            res.json(hint);
        }),
    );

    app.post(
        '/api/tutor/explain',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true, lang });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message, lang);

            if (typeof body.uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(body.uci)) {
                return validationResponse(res, 'uci', 'validation.invalid_uci', lang);
            }

            let moveHistory = [];
            if (body.move_history !== undefined && body.move_history !== null) {
                if (
                    !Array.isArray(body.move_history) ||
                    body.move_history.some((move) => typeof move !== 'string')
                ) {
                    return validationResponse(res, 'move_history', 'validation.invalid_move_history', lang);
                }
                moveHistory = body.move_history;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'validation.invalid_fen', lang);

            const explanation = await requestTutor().explainMove(
                fen,
                body.uci,
                { move_history: moveHistory },
                lang,
            );
            res.json(explanation);
        }),
    );

    app.post(
        '/api/tutor/engine-move',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true, lang });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message, lang);

            let skill = 5;
            if (body.skill !== undefined && body.skill !== null) {
                const skillCheck = parseIntegerField(body.skill, { min: 0, max: 20, lang });
                if (!skillCheck.ok) return validationResponse(res, 'skill', skillCheck.message, lang);
                skill = skillCheck.value;
            }

            let movetime = 700;
            if (body.movetime !== undefined && body.movetime !== null) {
                const movetimeCheck = parseIntegerField(body.movetime, { min: 100, max: 3000, lang });
                if (!movetimeCheck.ok) return validationResponse(res, 'movetime', movetimeCheck.message, lang);
                movetime = movetimeCheck.value;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'validation.invalid_fen', lang);

            const move = await requestTutor().engineMove(fen, skill, movetime, lang);
            res.json(move);
        }),
    );

    app.post(
        '/api/chat',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const messageCheck = validateStringField(body.message, {
                max: 2000,
                required: true,
                lang,
            });
            if (!messageCheck.ok) return validationResponse(res, 'message', messageCheck.message, lang);

            const fenCheck = validateStringField(body.fen, { max: 120, required: true, lang });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message, lang);
            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'validation.invalid_fen', lang);

            const moveHistoryCheck = validateMoveHistoryField(body.move_history, lang);
            if (!moveHistoryCheck.ok) {
                return validationResponse(res, 'move_history', moveHistoryCheck.message, lang);
            }
            const reviewMoveCheck = validateReviewMoveField(body.review_move, lang);
            if (!reviewMoveCheck.ok) {
                return validationResponse(res, 'review_move', reviewMoveCheck.message, lang);
            }

            const message = messageCheck.value.trim();
            if (message === '') {
                return res.status(422).json({ message: t(lang, 'error.chat_empty') });
            }

            const context = { move_history: moveHistoryCheck.value ?? [] };
            if (reviewMoveCheck.value) context.review_move = reviewMoveCheck.value;
            const result = await requestTutor().chat(fen, message, [], context, lang);

            res.json({
                user_message: { role: 'user', content: message, fen },
                assistant_message: { role: 'assistant', content: result.content, fen },
                source: result.source,
                analysis: result.analysis ?? null,
            });
        }),
    );

    app.get(
        '/api/puzzles/daily',
        asyncHandler(async (req, res) => {
            const data = await fetchDailyPuzzle({ lang: req.lang, fetchImpl });
            res.json(data);
        }),
    );

    app.post(
        '/api/import/remote',
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

            const platform = body.platform;
            if (!['lichess', 'chesscom'].includes(platform)) {
                return validationResponse(res, 'platform', 'validation.invalid_platform', lang);
            }

            let mode = body.mode ?? 'user';
            if (!['user', 'game'].includes(mode)) {
                return validationResponse(res, 'mode', 'validation.invalid_import_mode', lang);
            }
            if (platform === 'chesscom' && mode === 'game') {
                return validationResponse(
                    res,
                    'mode',
                    'validation.unsupported_chesscom_game_import',
                    lang,
                );
            }

            let count = 10;
            if (body.count !== undefined && body.count !== null && body.count !== '') {
                const countCheck = parseIntegerField(body.count, { min: 1, max: 20, lang });
                if (!countCheck.ok) return validationResponse(res, 'count', countCheck.message, lang);
                count = countCheck.value;
            }

            if (mode === 'game') {
                const inputCheck = validateStringField(body.input, {
                    max: 300,
                    required: true,
                    lang,
                });
                if (!inputCheck.ok) return validationResponse(res, 'input', inputCheck.message, lang);
                if (!extractLichessGameId(inputCheck.value)) {
                    return validationResponse(res, 'input', 'validation.invalid_game_url', lang);
                }
                const games = await importRemoteGames({
                    platform,
                    mode,
                    input: inputCheck.value,
                    lang,
                    fetchImpl,
                });
                return res.json({ games });
            }

            const usernameCheck = validateStringField(body.username, {
                max: 50,
                required: true,
                lang,
            });
            if (!usernameCheck.ok) {
                return validationResponse(res, 'username', usernameCheck.message, lang);
            }
            const username = usernameCheck.value.trim();
            if (!/^[A-Za-z0-9_.-]{1,50}$/.test(username)) {
                return validationResponse(res, 'username', 'validation.invalid_username', lang);
            }

            let year = null;
            let month = null;
            if (platform === 'chesscom') {
                const now = new Date();
                year = body.year ?? now.getUTCFullYear();
                month = body.month ?? now.getUTCMonth() + 1;
                const yearCheck = parseIntegerField(year, { min: 2007, max: 2100, lang });
                if (!yearCheck.ok) return validationResponse(res, 'year', yearCheck.message, lang);
                year = yearCheck.value;
                const monthCheck = parseIntegerField(month, { min: 1, max: 12, lang });
                if (!monthCheck.ok) return validationResponse(res, 'month', monthCheck.message, lang);
                month = monthCheck.value;
            }

            const games = await importRemoteGames({
                platform,
                mode: 'user',
                username,
                count,
                year,
                month,
                lang,
                fetchImpl,
            });
            res.json({ games });
        }),
    );

    app.get('/api/catalog/search', (req, res) => {
        const lang = req.lang;
        const qCheck = validateStringField(req.query.q ?? '', { max: 200, lang });
        if (!qCheck.ok) return validationResponse(res, 'q', qCheck.message, lang);

        let year = null;
        if (req.query.year !== undefined && req.query.year !== null && req.query.year !== '') {
            const yearCheck = parseIntegerField(req.query.year, { min: 1000, max: 2999, lang });
            if (!yearCheck.ok) return validationResponse(res, 'year', yearCheck.message, lang);
            year = yearCheck.value;
        }

        let result = null;
        if (req.query.result !== undefined && req.query.result !== null && req.query.result !== '') {
            if (!['1-0', '0-1', '1/2-1/2', '*'].includes(String(req.query.result))) {
                return validationResponse(res, 'result', 'validation.invalid_result', lang);
            }
            result = String(req.query.result);
        }

        let limit = 20;
        if (req.query.limit !== undefined && req.query.limit !== null && req.query.limit !== '') {
            const limitCheck = parseIntegerField(req.query.limit, { min: 1, max: 50, lang });
            if (!limitCheck.ok) return validationResponse(res, 'limit', limitCheck.message, lang);
            limit = limitCheck.value;
        }

        let offset = 0;
        if (req.query.offset !== undefined && req.query.offset !== null && req.query.offset !== '') {
            const offsetCheck = parseIntegerField(req.query.offset, { min: 0, max: 1000000, lang });
            if (!offsetCheck.ok) return validationResponse(res, 'offset', offsetCheck.message, lang);
            offset = offsetCheck.value;
        }

        const source =
            typeof req.query.source === 'string' && req.query.source.trim()
                ? req.query.source.trim().slice(0, 50)
                : null;

        res.json(
            db.searchCatalog({
                q: qCheck.value ?? '',
                year,
                result,
                source,
                limit,
                offset,
            }),
        );
    });

    app.get('/api/catalog/:id', (req, res) => {
        const lang = req.lang;
        const id = Number(req.params.id);
        const item = Number.isInteger(id) ? db.getCatalogGame(id) : null;
        if (!item) throw new NotFoundError(t(lang, 'error.catalog_not_found'));
        res.json(item);
    });

    app.post(
        '/api/import/screenshot',
        uploadMiddleware,
        asyncHandler(async (req, res) => {
            const lang = req.lang;
            if (!req.file) return validationResponse(res, 'image', 'validation.invalid_image', lang);

            const mime = req.file.mimetype || 'image/png';
            if (!allowedImageTypes.has(mime)) {
                return validationResponse(res, 'image', 'validation.invalid_image_type', lang);
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            let bottomColor = null;
            if (body.bottom_color !== undefined && body.bottom_color !== null && body.bottom_color !== '') {
                if (!['white', 'black'].includes(body.bottom_color)) {
                    return validationResponse(res, 'bottom_color', 'validation.invalid_color', lang);
                }
                bottomColor = body.bottom_color;
            }

            let sideToMove = null;
            if (body.side_to_move !== undefined && body.side_to_move !== null && body.side_to_move !== '') {
                if (!['w', 'b'].includes(body.side_to_move)) {
                    return validationResponse(res, 'side_to_move', 'validation.invalid_turn', lang);
                }
                sideToMove = body.side_to_move;
            }

            const importer = requestImporter();
            if (!importer.available()) {
                return res.status(503).json({ message: t(lang, 'error.screenshot_not_configured') });
            }

            const imageDataUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;

            try {
                const result = await importer.recognize(imageDataUrl, bottomColor, sideToMove, lang);
                res.json(result);
            } catch (error) {
                res.status(502).json({
                    message: t(lang, 'error.screenshot_failed', { message: error.message }),
                });
            }
        }),
    );

    app.use('/api', (req, res) => {
        res.status(404).json({ message: t(req.lang, 'error.not_found') });
    });

    // Static assets and the built SPA.
    app.use(express.static(path.join(config.root, 'public'), { index: false }));
    app.use(express.static(path.join(config.root, 'dist'), { index: false }));
    app.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const indexPath = path.join(config.root, 'dist', 'index.html');
        if (fs.existsSync(indexPath)) return res.sendFile(indexPath);
        res.status(404).send('Frontend not built. Run npm run build.');
    });

    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);

        if (error instanceof multer.MulterError) {
            if (error.code === 'LIMIT_FILE_SIZE') {
                return validationResponse(res, 'image', 'validation.image_too_large', req.lang);
            }
            return validationResponse(res, 'image', 'validation.image_processing', req.lang);
        }

        if (error?.type === 'entity.parse.failed') {
            return res.status(400).json({ message: t(req.lang, 'validation.invalid_json') });
        }

        if (error instanceof AppError) {
            const payload = { message: error.message };
            if (error.field) payload.errors = { [error.field]: [error.message] };
            return res.status(error.status).json(payload);
        }

        const status = Number(error?.status) || 500;
        if (status >= 500) console.error(error);
        const message = status >= 500 ? t(req.lang, 'error.internal') : error.message;
        res.status(status).json({ message });
    });

    return { app, db, config };
}
