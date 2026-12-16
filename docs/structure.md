# Project structure

``` text
server/
  index.js                       HTTP server entrypoint and graceful shutdown
  app.js                         Express app, routes, validation, static SPA serving
  config.js                      Environment configuration
  i18n.js                        English/Spanish server messages, prompts and fallbacks
  db.js                          SQLite schema and queries (node:sqlite)
  chess.js                       FEN validation/normalization, legal moves, UCI/SAN (chess.js)
  stockfish.js                   UCI client via child_process.spawn (1 thread, 16 MB hash)
  llm.js                         OpenAI-compatible client (text + vision)
  tutor.js                       Hints, move classification, chat, prompts and fallbacks
  screenshot.js                  Vision prompt + JSON/FEN extraction and normalization
  metadata.js                    PGN header -> normalized game metadata
  remoteImport.js                Lichess/Chess.com fetch and metadata enrichment
  puzzles.js                     Lichess daily puzzle -> ephemeral game + solution line
  catalog.js                     PGN catalog splitting, metadata, seed and importer logic
  seed/catalog.pgn               Bundled classic games seed (PGN Mentor)
  errors.js                      Typed application errors
test/
  api.test.js                    API and tutor tests (real Stockfish, mocked LLM/vision)
  access-session.test.js         Cloudflare Access session detection
  position-validator.test.js     Position legality checks
resources/js/
  App.vue, router.js, api.js, chessUtils.js, metadata.js, settings.js
  themes/index.js, themes/boards.js  Auto-discovered visual themes + board palettes/piece sets
  themes/<id>/                   theme.js (metadata) + theme.css (light/dark tokens)
  locales/<code>/                index.js + messages.js (auto-discovered languages)
  i18n/index.js                  vue-i18n setup and document language sync
  components/ChessBoard.vue      Board, selection, legal moves, arrows and highlights
  components/SetupBoard.vue      Free editable board for building positions by hand
  components/EvalBar.vue
  components/SettingsModal.vue   Tabs: appearance/visual themes, board/pieces, default level
  components/NewGameMenu.vue     Split button + dropdown for creating games
  components/BrandIcon.vue       Inline SVG brand logo using theme colors
  boardImage.js                  Board PNG export renderer
  views/GamesView.vue, NewGameView.vue, GameView.vue
resources/css/app.css            Tailwind v4 styles and light/dark CSS variables
public/pieces/<set>/            SVG piece sets from Lichess (see THIRD-PARTY.md)
docs/                            Zensical Markdown documentation and favicon
zensical.toml                   Zensical documentation configuration
bin/install-stockfish.sh         Downloads Stockfish
bin/catalog-import.js            Imports PGN collections into the historical catalog
bin/backup-db.sh                 Consistent SQLite dump (VACUUM INTO) to data/backups/
```
