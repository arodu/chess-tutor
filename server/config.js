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

function boolEnv(env, name, fallback = false) {
    const raw = env?.[name];
    if (raw === undefined || raw === null || raw === '') return fallback;
    return ['1', 'true', 'yes', 'on'].includes(String(raw).trim().toLowerCase());
}

function authMode(value) {
    const mode = String(value ?? '').trim().toLowerCase();
    return mode || 'none';
}

export function loadConfig(env = process.env) {
    const stockfishPath = env.STOCKFISH_PATH || path.join(ROOT, 'bin', 'stockfish');
    const cookieSecure = String(env.AUTH_COOKIE_SECURE ?? 'auto').trim().toLowerCase();
    const teamDomain = String(env.CLOUDFLARE_ACCESS_TEAM_DOMAIN ?? '')
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/\/+$/, '');

    return {
        root: ROOT,
        port: intEnv(env, 'PORT', 3000),
        dbPath: env.DB_DATABASE || env.DB_PATH || path.join(ROOT, 'data', 'database.sqlite'),
        auth: {
            mode: authMode(env.AUTH_MODE),
            registrationEnabled: boolEnv(env, 'AUTH_REGISTRATION_ENABLED', false),
            sessionDays: Math.max(1, Math.min(365, intEnv(env, 'AUTH_SESSION_DAYS', 30))),
            cookieSecure: ['true', '1', 'yes'].includes(cookieSecure)
                ? 'true'
                : ['false', '0', 'no'].includes(cookieSecure)
                  ? 'false'
                  : 'auto',
            cloudflare: {
                teamDomain,
                aud: String(env.CLOUDFLARE_ACCESS_AUD ?? '').trim(),
            },
            oidc: {
                issuerUrl: String(env.OIDC_ISSUER_URL ?? '')
                    .trim()
                    .replace(/\/+$/, ''),
                clientId: String(env.OIDC_CLIENT_ID ?? '').trim(),
                clientSecret: String(env.OIDC_CLIENT_SECRET ?? '').trim(),
                redirectUri: String(env.OIDC_REDIRECT_URI ?? '').trim(),
                scopes: String(env.OIDC_SCOPES ?? 'openid email profile').trim() || 'openid email profile',
                providerName: String(env.OIDC_PROVIDER_NAME ?? '').trim() || 'SSO',
            },
        },
        stockfish: {
            path: stockfishPath,
            fallbacks: [
                stockfishPath,
                path.join(ROOT, 'bin', 'stockfish'),
                '/usr/games/stockfish',
                '/usr/bin/stockfish',
            ],
            analysisDepth: intEnv(env, 'CHESS_ANALYSIS_DEPTH', 12),
            gameAnalysisDepth: intEnv(env, 'CHESS_GAME_ANALYSIS_DEPTH', 10),
            engineTimeout: intEnv(env, 'CHESS_ENGINE_TIMEOUT', 25),
        },
        llm: {
            baseUrl: env.LLM_BASE_URL || '',
            apiKey: env.LLM_API_KEY || '',
            model: env.LLM_MODEL || 'fast',
            analysisModel: env.LLM_ANALYSIS_MODEL || env.LLM_MODEL || 'fast',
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
