const localeModules = import.meta.glob('./*/index.js', { eager: true });

export const LOCALES = Object.entries(localeModules)
    .map(([path, module]) => {
        const match = /([^/]+)\/index\.js$/.exec(path);
        const fallbackCode = match ? match[1] : null;
        const locale = module.default || {};
        return {
            ...locale,
            code: locale.code || fallbackCode,
            label: locale.label || locale.code || fallbackCode,
            dir: locale.dir || 'ltr',
            messages: locale.messages || {},
        };
    })
    .filter((locale) => locale.code)
    .sort((a, b) => a.code.localeCompare(b.code));

export const LOCALE_CODES = LOCALES.map((locale) => locale.code);
export const DEFAULT_LOCALE = LOCALE_CODES.includes('en') ? 'en' : LOCALE_CODES[0] || 'en';

export function getLocale(code) {
    return LOCALES.find((locale) => locale.code === code) || LOCALES.find((locale) => locale.code === DEFAULT_LOCALE) || LOCALES[0];
}
