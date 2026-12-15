import { createI18n } from 'vue-i18n';
import { settings } from '../settings.js';
import en from './en.js';
import es from './es.js';

export const i18n = createI18n({
    legacy: false,
    locale: settings.language,
    fallbackLocale: 'en',
    messages: { en, es },
});

export function syncDocumentLanguage(language) {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language === 'es' ? 'es' : 'en';
}
