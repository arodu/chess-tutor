import { createI18n } from 'vue-i18n';
import { settings } from '../settings.js';
import { DEFAULT_LOCALE, LOCALES, getLocale } from '../locales/index.js';

const messages = Object.fromEntries(LOCALES.map((locale) => [locale.code, locale.messages]));

export const i18n = createI18n({
    legacy: false,
    locale: settings.language,
    fallbackLocale: DEFAULT_LOCALE,
    messages,
});

export function syncDocumentLanguage(language) {
    if (typeof document === 'undefined') return;
    const locale = getLocale(language);
    document.documentElement.lang = locale?.code || DEFAULT_LOCALE;
    document.documentElement.dir = locale?.dir || 'ltr';
}
