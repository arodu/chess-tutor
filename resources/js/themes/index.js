const themeModules = import.meta.glob('./*/theme.js', { eager: true });
import.meta.glob('./*/theme.css', { eager: true });

const definitions = Object.entries(themeModules)
    .map(([path, module]) => {
        const match = /([^/]+)\/theme\.js$/.exec(path);
        const fallbackId = match ? match[1] : null;
        return { ...(module.default || {}), id: module.default?.id || fallbackId };
    })
    .filter((theme) => theme.id)
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id));

export const THEMES = definitions;
export const THEME_IDS = definitions.map((theme) => theme.id);
export const DEFAULT_THEME_ID = THEME_IDS.includes('editorial') ? 'editorial' : THEME_IDS[0];

export function getTheme(id) {
    return definitions.find((theme) => theme.id === id) || definitions[0] || null;
}

export function isValidTheme(id) {
    return THEME_IDS.includes(id);
}

export function themeLabel(theme, language = 'en') {
    return theme?.labels?.[language] || theme?.labels?.en || theme?.id || '';
}

export function themeDescription(theme, language = 'en') {
    return theme?.descriptions?.[language] || theme?.descriptions?.en || '';
}

export function getThemeDefaults(id) {
    const theme = getTheme(id);
    return theme?.defaults && typeof theme.defaults === 'object' ? theme.defaults : null;
}

export function applyDesign(designId, element = document.documentElement) {
    if (typeof document === 'undefined') return;
    const theme = getTheme(designId);
    if (!theme) return;
    element.dataset.design = theme.id;
    for (const id of THEME_IDS) {
        element.classList.toggle(`design-${id}`, id === theme.id);
    }
}
