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
import { AppError, NotFoundError, ValidationError } from './errors.js';

function asyncHandler(handler) {
    return (req, res, next) => {
        Promise.resolve(handler(req, res, next)).catch(next);
    };
}

function validationResponse(res, field, message) {
    return res.status(422).json({
        message,
        errors: { [field]: [message] },
    });
}

function looksInteger(value) {
    return typeof value === 'number'
        ? Number.isInteger(value)
        : typeof value === 'string' && /^-?\d+$/.test(value.trim());
}

function parseIntegerField(value, { min = -Infinity, max = Infinity } = {}) {
    if (!looksInteger(value)) return { ok: false, message: 'Debe ser un número entero.' };
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) {
        return { ok: false, message: `Debe estar entre ${min} y ${max}.` };
    }
    return { ok: true, value: number };
}

function validateStringField(value, { max = null, required = false } = {}) {
    if (value === undefined || value === null) {
        if (required) return { ok: false, message: 'El campo es obligatorio.' };
        return { ok: true, value: undefined };
    }
    if (typeof value !== 'string') return { ok: false, message: 'Debe ser texto.' };
    if (required && value.trim() === '') return { ok: false, message: 'El campo es obligatorio.' };
    if (max !== null && value.length > max) {
        return { ok: false, message: `No puede superar los ${max} caracteres.` };
    }
    return { ok: true, value };
}

function defaultGameTitle(now = new Date()) {
    const pad = (value) => String(value).padStart(2, '0');
    return `Partida ${pad(now.getUTCDate())}/${pad(now.getUTCMonth() + 1)}/${now.getUTCFullYear()} ${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}`;
}

export function createApp(options = {}) {
    const config = options.config ?? loadConfig();
    const db = options.db ?? new ChessDb(config.dbPath);
    const stockfish = options.stockfish ?? new Stockfish(config);
    const llm = options.llm ?? new LlmClient(config);
    const tutor = options.tutor ?? new TutorService(stockfish, llm, config);
    const importer = options.importer ?? new ScreenshotImporter(llm, config);

    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '2mb' }));

    const upload = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    });
    const allowedImageTypes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

    app.use('/api', (_req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    app.get('/up', (_req, res) => {
        res.json({ ok: true });
    });

    app.get('/api/health', (_req, res) => {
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
        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

        const titleCheck = validateStringField(body.title, { max: 120 });
        if (!titleCheck.ok) return validationResponse(res, 'title', titleCheck.message);

        let source = 'manual';
        if (body.source !== undefined && body.source !== null) {
            if (!['manual', 'screenshot', 'fen'].includes(body.source)) {
                return validationResponse(res, 'source', 'El origen no es válido.');
            }
            source = body.source;
        }

        let mode = 'study';
        if (body.mode !== undefined && body.mode !== null) {
            if (!['study', 'engine'].includes(body.mode)) {
                return validationResponse(res, 'mode', 'El modo no es válido.');
            }
            mode = body.mode;
        }

        const initialFenCheck = validateStringField(body.initial_fen, { max: 120 });
        if (!initialFenCheck.ok) return validationResponse(res, 'initial_fen', initialFenCheck.message);
        const fen = ChessHelper.normalizeFen(initialFenCheck.value ?? ChessHelper.START_FEN);
        if (fen === null) {
            return validationResponse(res, 'initial_fen', 'La posición inicial (FEN) no es válida.');
        }

        let orientation = 'white';
        if (body.orientation !== undefined && body.orientation !== null) {
            if (!['white', 'black'].includes(body.orientation)) {
                return validationResponse(res, 'orientation', 'La orientación no es válida.');
            }
            orientation = body.orientation;
        }

        let engineLevel = 5;
        if (body.engine_level !== undefined && body.engine_level !== null) {
            const levelCheck = parseIntegerField(body.engine_level, { min: 0, max: 20 });
            if (!levelCheck.ok) return validationResponse(res, 'engine_level', levelCheck.message);
            engineLevel = levelCheck.value;
        }

        const title = String(titleCheck.value ?? '').trim() || defaultGameTitle();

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
            const gameId = Number(req.params.id);
            const game = Number.isInteger(gameId) ? db.getGame(gameId) : null;
            if (!game) throw new NotFoundError('Partida no encontrada.');

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const messageCheck = validateStringField(body.message, { max: 2000, required: true });
            if (!messageCheck.ok) return validationResponse(res, 'message', messageCheck.message);

            const fenCheck = validateStringField(body.fen, { max: 120 });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message);

            const fen = ChessHelper.normalizeFen(fenCheck.value ?? game.fen);
            if (fen === null) {
                return validationResponse(res, 'fen', 'La posición (FEN) no es válida.');
            }

            const message = messageCheck.value.trim();
            if (message === '') {
                return res.status(422).json({ message: 'Escribí una pregunta para el tutor.' });
            }

            const history = db
                .listMessages(game.id)
                .map((entry) => ({ role: entry.role, content: entry.content }));

            const userMessage = db.addMessage(game.id, 'user', message, fen);
            const moveHistory = (game.moves || []).map((move) => String(move?.san ?? ''));

            let result;
            try {
                result = await tutor.chat(fen, message, history, { move_history: moveHistory });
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
        if (!game) throw new NotFoundError('Partida no encontrada.');
        res.json({ ...game, messages: db.listMessages(game.id) });
    });

    app.patch('/api/games/:id', (req, res) => {
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId) : null;
        if (!game) throw new NotFoundError('Partida no encontrada.');

        const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
        const fields = {};

        if (Object.prototype.hasOwnProperty.call(body, 'title')) {
            const titleCheck = validateStringField(body.title, { max: 120 });
            if (!titleCheck.ok) return validationResponse(res, 'title', titleCheck.message);
            fields.title = String(titleCheck.value).trim() || game.title;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'fen')) {
            const fenCheck = validateStringField(body.fen, { max: 120, required: true });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message);
            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) {
                return res.status(422).json({
                    message: 'La posición (FEN) no es válida.',
                    errors: { fen: ['La posición (FEN) no es válida.'] },
                });
            }
            fields.fen = fen;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'moves')) {
            if (!Array.isArray(body.moves)) return validationResponse(res, 'moves', 'Las jugadas deben ser una lista.');
            fields.moves = body.moves;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'pgn')) {
            if (body.pgn !== null && typeof body.pgn !== 'string') {
                return validationResponse(res, 'pgn', 'El PGN debe ser texto o nulo.');
            }
            fields.pgn = body.pgn;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'orientation')) {
            if (!['white', 'black'].includes(body.orientation)) {
                return validationResponse(res, 'orientation', 'La orientación no es válida.');
            }
            fields.orientation = body.orientation;
        }

        if (Object.prototype.hasOwnProperty.call(body, 'engine_level')) {
            const levelCheck = parseIntegerField(body.engine_level, { min: 0, max: 20 });
            if (!levelCheck.ok) return validationResponse(res, 'engine_level', levelCheck.message);
            fields.engine_level = levelCheck.value;
        }

        const updated = db.updateGame(game.id, fields);
        res.json({ ...updated, messages: db.listMessages(game.id) });
    });

    app.delete('/api/games/:id', (req, res) => {
        const gameId = Number(req.params.id);
        const game = Number.isInteger(gameId) ? db.getGame(gameId) : null;
        if (!game) throw new NotFoundError('Partida no encontrada.');
        db.deleteGame(game.id);
        res.status(204).end();
    });

    app.post(
        '/api/analyze',
        asyncHandler(async (req, res) => {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message);

            let depth = null;
            if (body.depth !== undefined && body.depth !== null) {
                const depthCheck = parseIntegerField(body.depth, { min: 4, max: 20 });
                if (!depthCheck.ok) return validationResponse(res, 'depth', depthCheck.message);
                depth = depthCheck.value;
            }

            let multipv = 3;
            if (body.multipv !== undefined && body.multipv !== null) {
                const multipvCheck = parseIntegerField(body.multipv, { min: 1, max: 5 });
                if (!multipvCheck.ok) return validationResponse(res, 'multipv', multipvCheck.message);
                multipv = multipvCheck.value;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'La posición (FEN) no es válida.');

            const analysis = await tutor.analyze(fen, depth, multipv);
            res.json(analysis);
        }),
    );

    app.post(
        '/api/tutor/hint',
        asyncHandler(async (req, res) => {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message);

            let level = 1;
            if (body.level !== undefined && body.level !== null) {
                const levelCheck = parseIntegerField(body.level, { min: 1, max: 3 });
                if (!levelCheck.ok) return validationResponse(res, 'level', levelCheck.message);
                level = levelCheck.value;
            }

            let moveHistory = [];
            if (body.move_history !== undefined && body.move_history !== null) {
                if (
                    !Array.isArray(body.move_history) ||
                    body.move_history.some((move) => typeof move !== 'string')
                ) {
                    return validationResponse(res, 'move_history', 'El historial debe ser una lista de jugadas.');
                }
                moveHistory = body.move_history;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'La posición (FEN) no es válida.');

            const hint = await tutor.hint(fen, level, { move_history: moveHistory });
            res.json(hint);
        }),
    );

    app.post(
        '/api/tutor/explain',
        asyncHandler(async (req, res) => {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message);

            if (
                typeof body.uci !== 'string' ||
                !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(body.uci)
            ) {
                return validationResponse(res, 'uci', 'La jugada debe estar en formato UCI.');
            }

            let moveHistory = [];
            if (body.move_history !== undefined && body.move_history !== null) {
                if (
                    !Array.isArray(body.move_history) ||
                    body.move_history.some((move) => typeof move !== 'string')
                ) {
                    return validationResponse(res, 'move_history', 'El historial debe ser una lista de jugadas.');
                }
                moveHistory = body.move_history;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'La posición (FEN) no es válida.');

            const explanation = await tutor.explainMove(fen, body.uci, {
                move_history: moveHistory,
            });
            res.json(explanation);
        }),
    );

    app.post(
        '/api/tutor/engine-move',
        asyncHandler(async (req, res) => {
            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const fenCheck = validateStringField(body.fen, { max: 120, required: true });
            if (!fenCheck.ok) return validationResponse(res, 'fen', fenCheck.message);

            let skill = 5;
            if (body.skill !== undefined && body.skill !== null) {
                const skillCheck = parseIntegerField(body.skill, { min: 0, max: 20 });
                if (!skillCheck.ok) return validationResponse(res, 'skill', skillCheck.message);
                skill = skillCheck.value;
            }

            let movetime = 700;
            if (body.movetime !== undefined && body.movetime !== null) {
                const movetimeCheck = parseIntegerField(body.movetime, { min: 100, max: 3000 });
                if (!movetimeCheck.ok) return validationResponse(res, 'movetime', movetimeCheck.message);
                movetime = movetimeCheck.value;
            }

            const fen = ChessHelper.normalizeFen(fenCheck.value);
            if (fen === null) return validationResponse(res, 'fen', 'La posición (FEN) no es válida.');

            const move = await tutor.engineMove(fen, skill, movetime);
            res.json(move);
        }),
    );

    app.post(
        '/api/import/screenshot',
        upload.single('image'),
        asyncHandler(async (req, res) => {
            if (!req.file) {
                return validationResponse(res, 'image', 'La imagen es obligatoria.');
            }

            const mime = req.file.mimetype || 'image/png';
            if (!allowedImageTypes.has(mime)) {
                return validationResponse(res, 'image', 'El archivo debe ser una imagen jpeg, jpg, png o webp.');
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            let bottomColor = null;
            if (body.bottom_color !== undefined && body.bottom_color !== null && body.bottom_color !== '') {
                if (!['white', 'black'].includes(body.bottom_color)) {
                    return validationResponse(res, 'bottom_color', 'El color inferior no es válido.');
                }
                bottomColor = body.bottom_color;
            }

            let sideToMove = null;
            if (body.side_to_move !== undefined && body.side_to_move !== null && body.side_to_move !== '') {
                if (!['w', 'b'].includes(body.side_to_move)) {
                    return validationResponse(res, 'side_to_move', 'El turno no es válido.');
                }
                sideToMove = body.side_to_move;
            }

            if (!importer.available()) {
                return res.status(503).json({
                    message:
                        'El reconocimiento de capturas con IA no está configurado. Configurá LLM_BASE_URL y LLM_API_KEY (con un modelo de visión), o creá la partida pegando un FEN manualmente.',
                });
            }

            const imageDataUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;

            try {
                const result = await importer.recognize(imageDataUrl, bottomColor, sideToMove);
                res.json(result);
            } catch (error) {
                res.status(502).json({
                    message: `No se pudo reconocer la posición: ${error.message}`,
                });
            }
        }),
    );

    app.use('/api', (_req, res) => {
        res.status(404).json({ message: 'Recurso no encontrado.' });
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

    app.use((error, _req, res, next) => {
        if (res.headersSent) return next(error);

        if (error instanceof multer.MulterError) {
            if (error.code === 'LIMIT_FILE_SIZE') {
                return validationResponse(res, 'image', 'La imagen es demasiado grande (máximo 10 MB).');
            }
            return validationResponse(res, 'image', 'No se pudo procesar la imagen.');
        }

        if (error?.type === 'entity.parse.failed') {
            return res.status(400).json({ message: 'El cuerpo de la solicitud no es JSON válido.' });
        }

        if (error instanceof AppError) {
            const payload = { message: error.message };
            if (error.field) payload.errors = { [error.field]: [error.message] };
            return res.status(error.status).json(payload);
        }

        const status = Number(error?.status) || 500;
        if (status >= 500) console.error(error);
        const message = status >= 500 ? 'Error interno.' : error.message;
        res.status(status).json({ message });
    });

    return { app, db, config };
}
