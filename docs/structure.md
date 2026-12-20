# Project structure

``` text
server/
  index.js                       HTTP server entrypoint and graceful shutdown
  app.js                         Express app, routes, validation, auth middleware, static SPA serving
  config.js                      Environment configuration
  auth.js                        Facade re-exporting the auth manager and providers
  auth/index.js                  AuthManager provider registry (AUTH_MODE -> provider)
  auth/shared.js                 Session tokens/cookies, email and public-user helpers
  auth/jwt.js                    JWKS fetch/cache and RSA JWT verification (OIDC)
  auth/providers/none.js         Shared no-login provider
  auth/providers/password.js     Local email/password provider, sessions and user routes
  auth/providers/cloudflareAccess.js  Cloudflare Access header/JWT provider
  auth/providers/oidc.js         Generic OpenID Connect provider (discovery + PKCE)
  i18n.js                        English/Spanish server messages, prompts and fallbacks
  db.js                          SQLite schema and queries (node:sqlite), users/sessions/games/catalog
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
  api-auth.test.js               Auth modes, registration/login and per-user isolation
  auth.test.js                   Password hashing, cookies/sessions and Cloudflare Access JWT
  access-session.test.js         Cloudflare Access session detection
  position-validator.test.js     Position legality checks
resources/js/
  App.vue, router.js, api.js, auth.js, chessUtils.js, metadata.js, settings.js, settingsSync.js
  themes/index.js, themes/boards.js  Auto-discovered visual themes + board palettes/piece sets
  themes/<id>/                   theme.js (metadata) + theme.css (light/dark tokens)
  locales/<code>/                index.js + messages.js (auto-discovered languages)
  i18n/index.js                  vue-i18n setup and document language sync
  components/ChessBoard.vue      Board, selection, legal moves, arrows and highlights
  components/SetupBoard.vue      Free editable board for building positions by hand
  components/EvalBar.vue         Win-probability evaluation bar
  components/PlayerBar.vue       Player/opponent bar with color, turn, check/result badges
  components/MovesPanel.vue      Move navigation, view modes, notation and review playback/speed/key comment
  components/VariationsPanel.vue Variation and main-line switcher
  components/PuzzlePanel.vue     Daily puzzle info, rating, themes and status
  components/AnalysisPanel.vue   Compact engine analysis card (eval, top move, details)
  components/CoachPanel.vue      Unified Coach panel: hint cards, analysis, tutor feed, quick actions and review
  components/GameAnalysisPanel.vue On-demand full-game review, cached per game
  components/GameEndModal.vue    Mobile end-of-game summary with review shortcut and counts
  components/ReviewComment.vue        Shared review comment card above the board
  components/ReviewStrip.vue          Shared review move strip and playback controls
  components/MobileMovesStrip.vue Compact mobile horizontal moves strip under the board
  components/GameActionBar.vue   Mobile game action bar (Abort/Review / Hint / Undo / Options)
  components/ReviewActionBar.vue Shared review action bar (Coach / Best / Start-Pause-Continue + speed menu)
  components/GameInfoModal.vue   Info popup for historical games and puzzles
  reviewPlayback.js              Pure helper to step and detect key review moves
  reviewComment.js               Deterministic review comment text helper
  reviewArrows.js                Review board arrows helper (classification played / green best)
  components/AuthScreen.vue      Login/register screen for password mode and Access notice
  components/UserMenu.vue        Current user menu and sign-out
  components/MobileNav.vue       Compact mobile navigation menu
  components/SettingsModal.vue   Tabs: appearance/visual themes, board/pieces, game defaults, users (owner)
  components/NewGameMenu.vue     Split button + dropdown for creating games
  components/BrandIcon.vue       Inline SVG brand logo using theme colors
  boardImage.js                  Board PNG export renderer
  views/GamesView.vue, NewGameView.vue, GameView.vue
resources/css/app.css            Tailwind v4 styles and light/dark CSS variables
public/pieces/<set>/            SVG piece sets from Lichess (see THIRD-PARTY.md)
landing/                         Static HTML/CSS/JS landing page copied to site root
docs/                            Zensical Markdown technical docs (published under /docs/)
zensical.toml                   Zensical documentation configuration
bin/install-stockfish.sh         Downloads Stockfish
bin/catalog-import.js            Imports PGN collections into the historical catalog
bin/backup-db.sh                 Consistent SQLite dump (VACUUM INTO) to data/backups/
```
