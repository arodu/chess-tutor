# Visual themes

Each subfolder here is a selectable visual theme. `index.js` discovers every
`*/theme.js` and `*/theme.css` automatically with Vite's `import.meta.glob`, and
`settings.js` applies the selected theme through `data-design` on `<html>`.

## Add a new theme

1. Create a folder, for example `resources/js/themes/my-theme/`.
2. Add `theme.js`:

```js
export default {
    id: 'my-theme',
    order: 60,
    labels: { en: 'My theme', es: 'Mi tema' },
    descriptions: {
        en: 'Short description shown in Settings',
        es: 'Descripción corta para Configuración',
    },
    swatches: ['#f5f1e8', '#355c7d'],
    defaults: { boardTheme: 'classic', pieceSet: 'merida' }, // optional linked board defaults
};
```

3. Add `theme.css` with the shared tokens for the style and the light/dark
   palettes:

```css
html[data-design='my-theme'] {
    --font-display: Georgia, 'Times New Roman', serif;
    --font-body: ui-sans-serif, system-ui, sans-serif;
    --font-mono: ui-monospace, monospace;
    --heading-weight: 600;
    --heading-tracking: -0.01em;
    --kicker-tracking: 0.14em;
    --radius-card: 6px;
    --radius-control: 5px;
    --radius-sm: 3px;
    --shadow-card: none;
    --shadow-float: 0 24px 60px rgba(40, 25, 10, 0.18);
    --shadow-button: none;
    --header-blur: none;
    --page-glow: none;
}

html[data-design='my-theme'][data-theme='light'] {
    --app-bg: #f5f1e8;
    --header: #f5f1e8;
    --surface: #fffdf8;
    --surface-2: #ebe5d8;
    --surface-inset: #f7f3ea;
    --surface-hover: rgba(40, 33, 25, 0.06);
    --surface-soft: rgba(40, 33, 25, 0.04);
    --surface-soft-2: rgba(40, 33, 25, 0.025);
    --overlay: rgba(30, 25, 20, 0.45);
    --line: #d9d0c0;
    --line-strong: #c2b6a2;
    --line-soft: #e7dfd2;
    --ink: #221d17;
    --ink-strong: #17130e;
    --ink-soft: #3b332a;
    --ink-muted: #5c5042;
    --muted: #786b5a;
    --muted-2: #927f6a;
    --accent: #355c7d;
    --accent-strong: #294a66;
    --accent-ink: #ffffff;
    --accent-soft: #e1e9f1;
    --ok: #3f6548;
    --ok-soft: #e1ebdf;
    --warn: #8f6426;
    --warn-soft: #f1e7d4;
    --danger: #9a342c;
    --danger-soft: #f0dedb;
    --violet: #6d4a63;
    --violet-soft: #eadde5;
    --kicker-color: #355c7d;
    --glow-1: transparent;
    --glow-2: transparent;
}

html[data-design='my-theme'][data-theme='dark'] {
    /* Same token names with the dark palette. Copy editorial/dark as a base. */
}
```

The folder name is the theme id if `theme.js` omits it, but keeping `id` equal
to the folder name is recommended. The new theme appears automatically in
**Settings → Visual theme**; no registry or component edits are needed.

Visual themes only restyle the interface chrome by default. Board colors and piece sets are controlled independently by the Board settings, unless the user opts in to "Apply the theme's board and piece preferences" (then selecting a theme uses `defaults`, and manually changing a board setting unchecks it). Existing views use the token compatibility layer in `resources/css/app.css`
(legacy Tailwind classes are mapped to semantic tokens). New components should
prefer semantic tokens/classes directly so every theme can style them.

## Files

- `index.js`: auto-discovery, `THEMES`, `THEME_IDS`, `applyDesign`.
- `boards.js`: board palettes (`BOARD_THEMES`) and available SVG piece sets
  (`PIECE_SETS`; assets live in `public/pieces/<set>/`).
- `<id>/theme.js`: metadata, selector swatches and optional linked board/piece defaults.
- `<id>/theme.css`: token palettes for light and dark modes.
