# Themes & languages

## Visual themes

Every folder under `resources/js/themes/` with a `theme.js` and `theme.css` is
auto-discovered by Vite and appears in **Settings → Visual theme**; no registry
or component edit is needed. Add the metadata (id, order, localized
labels/descriptions, swatches, optional `defaults` for a preferred board
theme/piece set) and the CSS token palettes for
`html[data-design='id'][data-theme='light']` and `[data-theme='dark']`.

Visual themes restyle the interface chrome only by default: board colors and
piece sets remain controlled by Board settings, unless the user enables
“Apply the theme's board and piece preferences” in Appearance (changing a board
setting manually unlinks it, and re-checking applies the theme's defaults
again). See `resources/js/themes/README.md` for a complete example.

## Languages

Every folder under `resources/js/locales/` with an `index.js` (code, native
label, direction, messages) and `messages.js` is auto-discovered and shown in
**Settings → Language**; missing keys fall back to English. Backend messages,
tutor fallbacks and LLM prompts live in `server/i18n.js`, so add the matching
backend messages there when introducing a new language. See
`resources/js/locales/README.md`.
