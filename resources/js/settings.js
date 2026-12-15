import { reactive, watch } from 'vue';

const STORAGE_KEY = 'chess-tutor-settings';

const DEFAULT_SETTINGS = {
    theme: 'dark',
    language: 'en',
    defaultEngineLevel: 5,
    llmApiKey: '',
};

function normalizeSettings(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const theme = input.theme === 'light' ? 'light' : 'dark';
    const language = input.language === 'es' ? 'es' : 'en';
    const level = Number.parseInt(String(input.defaultEngineLevel ?? 5), 10);
    const defaultEngineLevel = Number.isFinite(level) ? Math.max(0, Math.min(20, level)) : 5;
    const llmApiKey = typeof input.llmApiKey === 'string' ? input.llmApiKey : '';

    return { theme, language, defaultEngineLevel, llmApiKey };
}

function loadSettings() {
    if (typeof localStorage === 'undefined') return normalizeSettings(DEFAULT_SETTINGS);
    try {
        return normalizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
    } catch {
        return normalizeSettings(DEFAULT_SETTINGS);
    }
}

export const settings = reactive(loadSettings());

export function applyTheme(theme) {
    if (typeof document === 'undefined') return;
    const isLight = theme === 'light';
    document.documentElement.classList.toggle('light', isLight);
    document.documentElement.classList.toggle('dark', !isLight);
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
    document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
}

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
