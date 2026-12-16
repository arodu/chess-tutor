import test from 'node:test';
import assert from 'node:assert/strict';
import { START_FEN } from '../resources/js/chessUtils.js';
import {
    buildQuickGamePayload,
    describeQuickSettings,
    normalizeQuickSettings,
    resolveQuickColor,
} from '../resources/js/quickGame.js';

test('normalizeQuickSettings applies defaults, validation and level clamping', () => {
    assert.deepEqual(normalizeQuickSettings(), { mode: 'engine', color: 'random', level: 5 });
    assert.deepEqual(normalizeQuickSettings(null), { mode: 'engine', color: 'random', level: 5 });
    assert.deepEqual(
        normalizeQuickSettings({
            quickMode: 'study',
            quickColor: 'black',
            defaultEngineLevel: '17',
        }),
        { mode: 'study', color: 'black', level: 17 },
    );
    assert.deepEqual(
        normalizeQuickSettings({
            quickMode: 'invalid',
            quickColor: 'green',
            defaultEngineLevel: 'bad',
        }),
        { mode: 'engine', color: 'random', level: 5 },
    );
    assert.equal(normalizeQuickSettings({ defaultEngineLevel: -4 }).level, 0);
    assert.equal(normalizeQuickSettings({ defaultEngineLevel: 99 }).level, 20);
});

test('resolveQuickColor respects fixed colors and randomizes with the RNG', () => {
    assert.equal(resolveQuickColor('white'), 'white');
    assert.equal(resolveQuickColor('black'), 'black');
    assert.equal(resolveQuickColor('random', () => 0.2), 'white');
    assert.equal(resolveQuickColor('random', () => 0.8), 'black');
    assert.equal(resolveQuickColor('unknown', () => 0.5), 'black');
});

test('describeQuickSettings formats engine and study summaries', () => {
    const t = (key, params = {}) =>
        Object.keys(params).length ? `${key}:${JSON.stringify(params)}` : key;
    assert.equal(
        describeQuickSettings(t, { quickMode: 'engine', quickColor: 'random', defaultEngineLevel: 7 }),
        'games.quickGameSummaryEngine:{"level":7,"color":"settings.quickGameColorRandom"}',
    );
    assert.equal(
        describeQuickSettings(t, { quickMode: 'study', quickColor: 'black', defaultEngineLevel: 7 }),
        'games.quickGameSummaryStudy:{"color":"settings.quickGameColorBlack"}',
    );
});

test('buildQuickGamePayload builds engine and study game payloads from settings', () => {
    assert.deepEqual(
        buildQuickGamePayload(
            { quickMode: 'engine', quickColor: 'white', defaultEngineLevel: 9 },
            () => 0.9,
        ),
        {
            title: '',
            source: 'manual',
            initial_fen: START_FEN,
            orientation: 'white',
            mode: 'engine',
            engine_level: 9,
        },
    );
    assert.deepEqual(
        buildQuickGamePayload(
            { quickMode: 'engine', quickColor: 'random', defaultEngineLevel: 12 },
            () => 0.1,
        ).orientation,
        'white',
    );
    assert.deepEqual(
        buildQuickGamePayload(
            { quickMode: 'study', quickColor: 'black', defaultEngineLevel: 12 },
            () => 0.1,
        ),
        {
            title: '',
            source: 'manual',
            initial_fen: START_FEN,
            orientation: 'black',
            mode: 'study',
            engine_level: 5,
        },
    );
});
