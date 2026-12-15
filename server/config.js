import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function intEnv(env, name, fallback) {
    const raw = env?.[name];
    if (raw === undefined || raw === null || raw === '') return fallback;
    const value = Number.parseInt(String(raw), 10);
    return Number.isFinite(value) ? value : fallback;
}

export function loadConfig(env = process.env) {
    const stockfishPath = env.STOCKFISH_PATH || path.join(ROOT, 'bin', 'stockfish');

    return {
        root: ROOT,
        port: intEnv(env, 'PORT', 3000),
        dbPath: env.DB_DATABASE || env.DB_PATH || path.join(ROOT, 'data', 'database.sqlite'),
        stockfish: {
            path: stockfishPath,
            fallbacks: [
                stockfishPath,
                path.join(ROOT, 'bin', 'stockfish'),
                '/usr/games/stockfish',
                '/usr/bin/stockfish',
            ],
            analysisDepth: intEnv(env, 'CHESS_ANALYSIS_DEPTH', 12),
            engineTimeout: intEnv(env, 'CHESS_ENGINE_TIMEOUT', 25),
        },
        llm: {
            baseUrl: env.LLM_BASE_URL || '',
            apiKey: env.LLM_API_KEY || '',
            model: env.LLM_MODEL || 'fast',
            visionModel: env.LLM_VISION_MODEL || 'vision',
            visionMaxTokens: intEnv(env, 'LLM_VISION_MAX_TOKENS', 4000),
            timeout: intEnv(env, 'LLM_TIMEOUT', 60),
            fetch: env.LLM_FETCH || null,
        },
    };
}

export function loadEnvFileIfPresent(file = path.join(ROOT, '.env')) {
    if (!fs.existsSync(file)) return;
    try {
        process.loadEnvFile(file);
    } catch (error) {
        console.warn(`[chess-tutor] no se pudo leer .env: ${error.message}`);
    }
}
