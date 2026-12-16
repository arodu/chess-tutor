# AGENTS — chess-tutor

Chess tutor with a Node.js 26 backend (Express 5 + built-in `node:sqlite`) and a Vue 3 SPA
(Vite + Tailwind v4), using Stockfish and an optional OpenAI-compatible LLM.
Repo lives at `~/labs/chess-tutor` and is deployed in the homelab at
`https://priv.arodu.dev/chess/` (no app auth; Cloudflare Access at the edge).

## Commands

```bash
npm test                      # API/tutor tests (real Stockfish, mocked LLM/vision)
npm run build                 # build frontend to dist/
npm run dev                   # Node API on :3000 + Vite dev server
npm start                     # serve API + built frontend on :3000
npm run catalog:import -- ... # import PGN collections into the historical catalog
bin/install-stockfish.sh      # download Stockfish GPLv3 to bin/stockfish (gitignored)
```

## Architecture

- `server/app.js`: Express routes for CRUD `/api/games` (sources `manual`, `screenshot`, `fen`,
  `pgn`, `lichess`, `chesscom`, `catalog`; POST accepts `moves`, `variations`, `pgn`, `metadata`),
  `/api/games/:id/chat`, stateless `/api/chat`, `/api/puzzles/daily`, `/api/import/remote`,
  `/api/catalog/search`, `/api/catalog/:id`, `/api/analyze`,
  `/api/tutor/hint|explain|engine-move`, `/api/import/screenshot`, `/api/health`, `/up`, static SPA
  serving. Reads `X-App-Language` for responses; the LLM key comes from the server environment (`LLM_API_KEY`).
- `server/i18n.js`: English (default) and Spanish server messages, prompts and deterministic
  fallbacks.
- `server/stockfish.js`: UCI client via `child_process.spawn` (1 thread, hash 16 MB). Always returns
  evaluation from White's perspective (`eval_white`) and `lines[].pv_san`.
- `server/tutor.js`: 3-level hints, move classification by evaluation loss
  (best/excellent/good/inaccuracy/mistake/blunder), chat and prompts. There is **always** a
  deterministic fallback if the LLM is not configured or fails.
- `server/llm.js`: OpenAI-compatible client (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`,
  `LLM_VISION_MODEL`). In the homelab it points to `http://llm-gateway:4010/v1`.
- `server/screenshot.js`: vision → JSON with FEN → normalization/validation with `server/chess.js`;
  never assumes the model's FEN is valid.
- `server/chess.js`: uses `chess.js` (BSD-2-Clause) for FEN, legality, SAN and position status.
- `server/metadata.js`, `server/remoteImport.js`, `server/puzzles.js`, `server/catalog.js`: PGN
  metadata normalization, Lichess/Chess.com fetching, daily Lichess puzzle transformation and the
  local historical catalog (seed `server/seed/catalog.pgn`; CLI `bin/catalog-import.js`). The
  catalog uses `catalog_games` in the same SQLite DB with a normalized `search_text` column.
- `docs/`: static GitHub Pages project website (landing page, `styles.css`, bundled Cburnett piece
  SVGs in `docs/assets/pieces/`); `.github/workflows/pages.yml` publishes it on pushes touching
  `docs/` when Pages source is set to GitHub Actions. The app footer links to
  `https://github.com/arodu/chess-tutor` with the GitHub logo.
- Frontend: `resources/js/views/GameView.vue` orchestrates board, analysis, hints, feedback, chat and
  variation lines (`mainMoves` + `variations` + `activeLineId`), plus ephemeral daily puzzle mode at
  `/puzzles/daily` (no persistence, solution validation, stateless chat); `views/NewGameView.vue`
  unifies creating a game, screenshot/PGN import, remote Lichess/Chess.com import and historical
  catalog search; `components/ChessBoard.vue` renders the board,
  selection, legal moves, arrows (`arrows`) and highlights (`highlights`). `settings.js` stores user
  preferences in `localStorage` (color mode, visual theme, language, board theme, piece set, default
  Stockfish level, board-theme link flag). Visual themes are auto-discovered from
  `resources/js/themes/<id>/{theme.js,theme.css}` (metadata plus light/dark tokens; add a folder to
  add a theme, no registry edit); `resources/js/themes/boards.js` defines board palettes and piece
  sets under `public/pieces/`. Visual themes never change the board. Languages are auto-discovered
  from `resources/js/locales/<code>/{index.js,messages.js}` via `locales/index.js`; URLs are English
  (`/games`, `/games/new`, `/games/:id`) with redirects for legacy Spanish routes. Client-side move
  legality uses `chess.js`; the frontend persists `fen`, `moves`, `variations`, `metadata` and `pgn`
  via `PATCH /api/games/:id`. Variations are stored as `{ id, parentId, parentPly, moves }` objects
  attached to `'main'` or another variation while the main line stays in `games.moves`. Imported
  game metadata (players, Elo, date, event, opening, time control, source link, etc.) lives in
  `games.metadata`; `resources/js/metadata.js` normalizes PGN headers on the client.

## Conventions

- Code, comments, tests and documentation are in English. UI copy is internationalized through
  `vue-i18n` (English default, Spanish translation); prompts and user-facing API messages are
  selected from the `X-App-Language` request header (`en`/`es`).
- The frontend must use `import.meta.env.BASE_URL` for API routes, router and pieces (the app is
  served under `/chess/` in the homelab; in local dev it is `/`). Do not hardcode absolute `/api` or
  `/pieces` paths.
- Styles use Tailwind v4 in `resources/css/app.css`; Vue components use `<script setup>`.
- Do not commit or push without an explicit request (`~/.config/opencode/ALWAYS.md`).
- Do not version `bin/stockfish` (GPLv3 binary, downloaded) or `.env`.

## Deploy

`Dockerfile` is multi-stage using the cached homelab `node:26-slim` image: the assets stage builds
the frontend with `VITE_BASE_PATH=/chess/` and the runtime stage installs Stockfish via apt, serves
`server/` plus built `dist/`, and listens on port 3000. `docker-compose.yml` uses SQLite in volume
`chess-tutor-data`; `docker-compose.edge.yml` connects alias `chess-tutor` to the `edge` network.
Caddy needs `handle_path /chess/*` → `chess-tutor:3000` (host `priv.arodu.dev`). Deploy is via
GitHub Actions + the panel webhook (`homelab-home`, `build` mode).
