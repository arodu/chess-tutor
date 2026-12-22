import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, loadConfig, loadEnvFileIfPresent } from '../server/config.js';
import { AppError, NotFoundError, ServiceError, ValidationError } from '../server/errors.js';

test('loadConfig uses defaults and parses environment overrides', () => {
    const defaults = loadConfig({});
    assert.equal(defaults.root, ROOT);
    assert.equal(defaults.port, 3000);
    assert.equal(defaults.dbPath, path.join(ROOT, 'data', 'database.sqlite'));
    assert.deepEqual(defaults.auth, {
        mode: 'none',
        registrationEnabled: false,
        sessionDays: 30,
        cookieSecure: 'auto',
        cloudflare: { teamDomain: '', aud: '' },
        oidc: {
            issuerUrl: '',
            clientId: '',
            clientSecret: '',
            redirectUri: '',
            scopes: 'openid email profile',
            providerName: 'SSO',
        },
    });
    assert.equal(defaults.stockfish.analysisDepth, 12);
    assert.equal(defaults.stockfish.gameAnalysisDepth, 10);
    assert.equal(defaults.stockfish.engineTimeout, 25);
    assert.equal(defaults.llm.model, 'fast');
    assert.equal(defaults.llm.analysisModel, 'fast');
    assert.equal(defaults.llm.visionModel, 'vision');
    assert.equal(defaults.llm.visionMaxTokens, 4000);
    assert.equal(defaults.llm.timeout, 60);

    const custom = loadConfig({
        PORT: '4321',
        DB_PATH: '/tmp/custom.sqlite',
        STOCKFISH_PATH: '/opt/stockfish',
        CHESS_ANALYSIS_DEPTH: '16',
        CHESS_GAME_ANALYSIS_DEPTH: '12',
        CHESS_ENGINE_TIMEOUT: '30',
        LLM_BASE_URL: 'http://llm.test/v1',
        LLM_API_KEY: 'key',
        LLM_MODEL: 'smart',
        LLM_ANALYSIS_MODEL: 'fast-analysis',
        LLM_VISION_MODEL: 'vision-pro',
        LLM_VISION_MAX_TOKENS: '1200',
        LLM_TIMEOUT: '15',
        LLM_FETCH: 'custom-fetch',
        AUTH_MODE: 'password',
        AUTH_REGISTRATION_ENABLED: 'true',
        AUTH_SESSION_DAYS: '14',
        AUTH_COOKIE_SECURE: 'true',
        CLOUDFLARE_ACCESS_TEAM_DOMAIN: 'https://team.cloudflareaccess.com/',
        CLOUDFLARE_ACCESS_AUD: 'aud-1',
        OIDC_ISSUER_URL: 'https://idp.example.test/',
        OIDC_CLIENT_ID: 'client-1',
        OIDC_CLIENT_SECRET: 'secret-1',
        OIDC_REDIRECT_URI: 'https://app.example.test/api/auth/oidc/callback',
        OIDC_SCOPES: 'openid email',
        OIDC_PROVIDER_NAME: 'Authentik',
    });
    assert.equal(custom.auth.mode, 'password');
    assert.equal(custom.auth.registrationEnabled, true);
    assert.equal(custom.auth.sessionDays, 14);
    assert.equal(custom.auth.cookieSecure, 'true');
    assert.deepEqual(custom.auth.cloudflare, {
        teamDomain: 'team.cloudflareaccess.com',
        aud: 'aud-1',
    });
    assert.deepEqual(custom.auth.oidc, {
        issuerUrl: 'https://idp.example.test',
        clientId: 'client-1',
        clientSecret: 'secret-1',
        redirectUri: 'https://app.example.test/api/auth/oidc/callback',
        scopes: 'openid email',
        providerName: 'Authentik',
    });
    assert.equal(custom.port, 4321);
    assert.equal(custom.dbPath, '/tmp/custom.sqlite');
    assert.equal(custom.stockfish.path, '/opt/stockfish');
    assert.equal(custom.stockfish.analysisDepth, 16);
    assert.equal(custom.stockfish.gameAnalysisDepth, 12);
    assert.equal(custom.stockfish.engineTimeout, 30);
    assert.equal(custom.llm.baseUrl, 'http://llm.test/v1');
    assert.equal(custom.llm.apiKey, 'key');
    assert.equal(custom.llm.model, 'smart');
    assert.equal(custom.llm.analysisModel, 'fast-analysis');
    assert.equal(custom.llm.visionModel, 'vision-pro');
    assert.equal(custom.llm.visionMaxTokens, 1200);
    assert.equal(custom.llm.timeout, 15);
    assert.equal(custom.llm.fetch, 'custom-fetch');
});

test('loadConfig falls back on non-numeric environment values', () => {
    const config = loadConfig({
        PORT: 'bad',
        CHESS_ANALYSIS_DEPTH: 'x',
        CHESS_ENGINE_TIMEOUT: '',
        LLM_VISION_MAX_TOKENS: 'NaN',
        LLM_TIMEOUT: '-',
        AUTH_MODE: ' Unsupported ',
        AUTH_SESSION_DAYS: '0',
        AUTH_COOKIE_SECURE: 'weird',
    });
    assert.equal(config.auth.mode, 'unsupported');
    assert.equal(config.auth.sessionDays, 1);
    assert.equal(config.auth.cookieSecure, 'auto');
    assert.equal(config.port, 3000);
    assert.equal(config.stockfish.analysisDepth, 12);
    assert.equal(config.stockfish.engineTimeout, 25);
    assert.equal(config.llm.visionMaxTokens, 4000);
    assert.equal(config.llm.timeout, 60);
});

test('loadEnvFileIfPresent ignores missing files and loads existing env files', (t) => {
    assert.doesNotThrow(() => loadEnvFileIfPresent(path.join(os.tmpdir(), 'does-not-exist-chess.env')));

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-config-test-'));
    const file = path.join(dir, '.env');
    fs.writeFileSync(file, 'CHESS_TUTOR_CONFIG_TEST=VALUE_FROM_FILE\n');
    t.after(() => {
        delete process.env.CHESS_TUTOR_CONFIG_TEST;
        fs.rmSync(dir, { recursive: true, force: true });
    });

    loadEnvFileIfPresent(file);
    assert.equal(process.env.CHESS_TUTOR_CONFIG_TEST, 'VALUE_FROM_FILE');
});

test('error classes expose expected statuses, names and fields', () => {
    const base = new AppError('base');
    assert.equal(base.name, 'AppError');
    assert.equal(base.status, 500);
    assert.equal(base.field, null);

    const service = new ServiceError('unavailable');
    assert.equal(service.name, 'ServiceError');
    assert.equal(service.status, 503);
    assert.ok(service instanceof AppError);

    const validation = new ValidationError('bad field', 'title');
    assert.equal(validation.name, 'ValidationError');
    assert.equal(validation.status, 422);
    assert.equal(validation.field, 'title');
    assert.ok(validation instanceof AppError);

    const notFound = new NotFoundError();
    assert.equal(notFound.status, 404);
    assert.equal(typeof notFound.message, 'string');
    assert.ok(notFound instanceof AppError);
});
