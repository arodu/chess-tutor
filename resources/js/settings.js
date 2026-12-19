import { reactive, watch } from 'vue';
import { BOARD_THEME_IDS, PIECE_SETS } from './themes/boards.js';
import { DEFAULT_LOCALE, LOCALE_CODES } from './locales/index.js';
import { detectBrowserLanguage } from './localeDetection.js';
import { DEFAULT_THEME_ID, applyDesign, isValidTheme } from './themes/index.js';

const STORAGE_KEY = 'chess-tutor-settings';

const DEFAULT_SETTINGS = {
    theme: 'dark',
    design: DEFAULT_THEME_ID || 'editorial',
    language: DEFAULT_LOCALE,
    defaultEngineLevel: 5,
    quickMode: 'engine',
    quickColor: 'random',
    explainMoves: false,
    soundEnabled: true,
    playerName: '',
    boardTheme: 'classic',
    pieceSet: 'cburnett',
};

export function normalizeSettings(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const theme = input.theme === 'light' ? 'light' : 'dark';
    const design = isValidTheme(input.design) ? input.design : DEFAULT_SETTINGS.design;
    const language = LOCALE_CODES.includes(input.language) ? input.language : DEFAULT_LOCALE;
    const level = Number.parseInt(String(input.defaultEngineLevel ?? 5), 10);
    const defaultEngineLevel = Number.isFinite(level) ? Math.max(0, Math.min(20, level)) : 5;
    const quickMode = input.quickMode === 'study' ? 'study' : 'engine';
    const quickColor = ['white', 'black', 'random'].includes(input.quickColor)
        ? input.quickColor
        : DEFAULT_SETTINGS.quickColor;
    const explainMoves = input.explainMoves === true;
    const soundEnabled =
        typeof input.soundEnabled === 'boolean' ? input.soundEnabled : DEFAULT_SETTINGS.soundEnabled;
    const playerName =
        typeof input.playerName === 'string' ? input.playerName.trim().slice(0, 40) : '';
    const linkBoardToTheme = input.linkBoardToTheme === true;
    const boardTheme = BOARD_THEME_IDS.includes(input.boardTheme) ? input.boardTheme : 'classic';
    const pieceSet = PIECE_SETS.includes(input.pieceSet) ? input.pieceSet : 'cburnett';

    return {
        theme,
        design,
        language,
        defaultEngineLevel,
        quickMode,
        quickColor,
        explainMoves,
        soundEnabled,
        playerName,
        linkBoardToTheme,
        boardTheme,
        pieceSet,
    };
}

function detectedLanguage() {
    return detectBrowserLanguage(
        typeof navigator !== 'undefined' ? navigator : null,
        LOCALE_CODES,
        DEFAULT_LOCALE,
    );
}

function loadSettings() {
    if (typeof localStorage === 'undefined') {
        return normalizeSettings({ ...DEFAULT_SETTINGS, language: detectedLanguage() });
    }
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        const raw = stored && typeof stored === 'object' ? stored : {};
        const input = LOCALE_CODES.includes(raw.language)
            ? raw
            : { ...raw, language: detectedLanguage() };
        return normalizeSettings(input);
    } catch {
        return normalizeSettings({ ...DEFAULT_SETTINGS, language: detectedLanguage() });
    }
}

export const settings = reactive(loadSettings());

export function applySettings(raw) {
    Object.assign(settings, normalizeSettings(raw));
}

export function snapshotSettings() {
    return {
        theme: settings.theme,
        design: settings.design,
        language: settings.language,
        defaultEngineLevel: settings.defaultEngineLevel,
        quickMode: settings.quickMode,
        quickColor: settings.quickColor,
        explainMoves: settings.explainMoves,
        soundEnabled: settings.soundEnabled,
        playerName: settings.playerName,
        linkBoardToTheme: settings.linkBoardToTheme,
        boardTheme: settings.boardTheme,
        pieceSet: settings.pieceSet,
    };
}

export function applyTheme(theme) {
    if (typeof document === 'undefined') return;
    const isLight = theme === 'light';
    document.documentElement.classList.toggle('light', isLight);
    document.documentElement.classList.toggle('dark', !isLight);
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
    document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
}

applyDesign(settings.design);
applyTheme(settings.theme);

watch(
    settings,
    (value) => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
        } catch {
            // Storage may be unavailable (private mode, etc.).
        }
    },
    { deep: true },
);

watch(
    () => settings.theme,
    (theme) => applyTheme(theme),
);

watch(
    () => settings.design,
    (design) => applyDesign(design),
);
