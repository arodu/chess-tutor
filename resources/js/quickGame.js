import { START_FEN } from './chessUtils.js';

export const QUICK_MODES = ['engine', 'study'];
export const QUICK_COLORS = ['white', 'black', 'random'];

export function normalizeQuickSettings(input = {}) {
    const mode = input?.quickMode === 'study' ? 'study' : 'engine';
    const color = QUICK_COLORS.includes(input?.quickColor) ? input.quickColor : 'random';
    const parsedLevel = Number.parseInt(String(input?.defaultEngineLevel ?? 5), 10);
    const level = Number.isFinite(parsedLevel) ? Math.max(0, Math.min(20, parsedLevel)) : 5;
    return { mode, color, level };
}

export function resolveQuickColor(preference = 'random', random = Math.random) {
    if (preference === 'white' || preference === 'black') return preference;
    return random() < 0.5 ? 'white' : 'black';
}

export function describeQuickSettings(t, input = {}) {
    const { mode, color, level } = normalizeQuickSettings(input);
    const colorLabel =
        color === 'white'
            ? t('settings.quickGameColorWhite')
            : color === 'black'
              ? t('settings.quickGameColorBlack')
              : t('settings.quickGameColorRandom');
    return mode === 'study'
        ? t('games.quickGameSummaryStudy', { color: colorLabel })
        : t('games.quickGameSummaryEngine', { level, color: colorLabel });
}

export function buildQuickGamePayload(settings = {}, random = Math.random) {
    const { mode, color, level } = normalizeQuickSettings(settings);
    return {
        title: '',
        source: 'manual',
        initial_fen: START_FEN,
        orientation: resolveQuickColor(color, random),
        mode,
        engine_level: mode === 'engine' ? level : 5,
    };
}
