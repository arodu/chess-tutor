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
import * as ChessHelper from './chess.js';
import { AppError, NotFoundError } from './errors.js';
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

function defaultGameTitle(lang = 'en', now = new Date()) {
    const pad = (value) => String(value).padStart(2, '0');
    return `${t(lang, 'game.default_title')} ${pad(now.getUTCDate())}/${pad(now.getUTCMonth() + 1)}/${now.getUTCFullYear()} ${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}`;
}

export function createApp(options = {}) {
    const config = options.config ?? loadConfig();
    const db = options.db ?? new ChessDb(config.dbPath);
    const stockfish = options.stockfish ?? new Stockfish(config);
    const baseLlm = options.llm ?? new LlmClient(config);

    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '2mb' }));

    app.use((req, _res, next) => {
        req.lang = normalizeLanguage(
            req.get('X-App-Language') || req.get('Accept-Language') || 'en',
        );
        next();
    });

    // Build per-request services so a user can send their own LLM API key.
    function requestLlm(req) {
        const apiKey = String(req.get('X-LLM-API-Key') || '').trim();
        if (!apiKey) return baseLlm;
        return new LlmClient({
            ...config,
            llm: { ...config.llm, apiKey },
        });
    }

    function requestTutor(req) {
        return new TutorService(stockfish, requestLlm(req), config);
    }

    function requestImporter(req) {
        return new ScreenshotImporter(requestLlm(req), config);
    }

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
        const llm = requestLlm(req);
        res.json({
            engine_available: stockfish.available(),
            llm_available: llm.textAvailable(),
            vision_available: llm.visionAvailable(),
        });
    });

    app.get('/api/games', (_req, res) => {
        res.json(db.listGames());
    });

    app.post('/api/games', (req, res) => {
        const lang = req.lang;
        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

        const titleCheck = validateStringField(body.title, { max: 120, lang });
        if (!titleCheck.ok) return validationResponse(res, 'title', titleCheck.message, lang);

        let source = 'manual';
        if (body.source !== undefined && body.source !== null) {
            if (!['manual', 'screenshot', 'fen'].includes(body.source)) {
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

        const title = String(titleCheck.value ?? '').trim() || defaultGameTitle(lang);

        const game = db.createGame({
            title,
            source,
            mode,
            initial_fen: fen,
            fen,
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
            const game = Number.isInteger(gameId) ? db.getGame(gameId) : null;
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

            const history = db
                .listMessages(game.id)
                .map((entry) => ({ role: entry.role, content: entry.content }));

            const userMessage = db.addMessage(game.id, 'user', message, fen);
            const moveHistory = (game.moves || []).map((move) => String(move?.san ?? ''));

            let result;
            try {
                result = await requestTutor(req).chat(fen, message, history, { move_history: moveHistory }, lang);
            } catch (error) {
                db.deleteMessage(userMessage.id);
                throw error;
            }

            const assistantMessage = db.addMessage(game.id, 'assistant', result.content, fen);

            res.json({
                user_message: userMessage,
                assistant_message: assistantMessage,
                source: result.source,
            });
        }),
    );

    app.get('/api/games/:id', (req, res) => {
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId) : null;
        if (!game) throw new NotFoundError(t(req.lang, 'error.game_not_found'));
        res.json({ ...game, messages: db.listMessages(game.id) });
    });

    app.patch('/api/games/:id', (req, res) => {
        const lang = req.lang;
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId) : null;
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

        const updated = db.updateGame(game.id, fields);
        res.json({ ...updated, messages: db.listMessages(game.id) });
    });

    app.delete('/api/games/:id', (req, res) => {
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId) : null;
        if (!game) throw new NotFoundError(t(req.lang, 'error.game_not_found'));
        db.deleteGame(game.id);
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

            const analysis = await requestTutor(req).analyze(fen, depth, multipv, lang);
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

            const hint = await requestTutor(req).hint(fen, level, { move_history: moveHistory }, lang);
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

            const explanation = await requestTutor(req).explainMove(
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

            const move = await requestTutor(req).engineMove(fen, skill, movetime, lang);
            res.json(move);
        }),
    );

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

            const importer = requestImporter(req);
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
