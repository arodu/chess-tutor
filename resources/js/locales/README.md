# UI languages

Each subfolder here is an interface language. `index.js` discovers every
`*/index.js` automatically with Vite's `import.meta.glob`; `../i18n/index.js`
registers the messages with `vue-i18n` and `settings.js` validates the selected
language against the discovered codes.

## Add a new language

1. Create a folder, for example `resources/js/locales/fr/`.
2. Add `index.js`:

```js
import messages from './messages.js';

export default {
    code: 'fr',
    label: 'Français',
    dir: 'ltr', // use 'rtl' for right-to-left languages
    messages,
};
```

3. Copy `resources/js/locales/en/messages.js` to
   `resources/js/locales/fr/messages.js` and translate the values. Keep the
   same keys as English; any missing key falls back to English at runtime.
4. The language appears automatically in **Settings → Language**.

UI copy is in the locale files. Backend API messages, tutor fallbacks and LLM
prompts live in `server/i18n.js`; when adding a language, add the matching
backend messages there too so `/api/*` responses and tutor replies are localized.
