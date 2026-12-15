import '../css/app.css';
import { watch } from 'vue';
import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import { i18n, syncDocumentLanguage } from './i18n/index.js';
import { settings } from './settings.js';

syncDocumentLanguage(settings.language);
document.title = i18n.global.t('app.title');

watch(
    () => settings.language,
    (language) => {
        i18n.global.locale.value = language;
        syncDocumentLanguage(language);
        document.title = i18n.global.t('app.title');
    },
);

createApp(App).use(router).use(i18n).mount('#app');
