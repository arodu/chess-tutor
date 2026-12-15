# Chess Tutor

Personal chess tutor powered by AI. Backend **Node.js 26** (Express 5 + built-in `node:sqlite`) and
frontend **Vue 3** (Vite + Tailwind CSS), with **Stockfish** as the analysis engine and an
OpenAI-compatible LLM (text and vision) for explanations and screenshot recognition.

Designed for self-hosting, with no built-in authentication: put it behind your own reverse proxy
and access control (for example Cloudflare Access, Authelia, or a private network). The UI and AI
responses support English and Spanish, with English as the default; users can switch theme,
language, default Stockfish level and optionally provide their own LLM API key from the Settings
panel.

Project website: **https://arodu.github.io/chess-tutor/** (static landing page in `docs/`,
published by `.github/workflows/pages.yml`).

## Features

- **Games from scratch**: one unified *New game* screen for starting from the initial position,
  custom FEN, importing a screenshot or importing a PGN, in study mode (move both sides) or against
  Stockfish (pick your color and a level 0–20, from beginner to expert, with an approximate Elo
  label per level).
- **PGN import**: paste or upload a `.pgn` file; the game is parsed with `chess.js`, the title is
  suggested from the PGN headers, and the imported game opens on the last move for step-by-step
  review and analysis. One game (main line) per import.
- **Remote import (Lichess / Chess.com)**: from the PGN tab, fetch a player's recent games on
  Lichess (username + count), a Chess.com monthly archive (username + year/month), or a specific
  Lichess game by URL/ID. Multiple results show a picker; games are fetched by the backend with a
  proper User-Agent. Imported games keep normalized metadata (players, Elo, date, event/site,
  result, opening/ECO, time control/class, variant, termination, accuracies and source link),
  shown in the game view and stored in `games.metadata`.
- **Historical catalog**: built-in searchable catalog (`GET /api/catalog/search`, SQLite
  `catalog_games`) seeded with 19 classic games and extensible with `bin/catalog-import.js`. Search
  by player, event, opening, year or result from *New game → PGN*; selected games load into the PGN
  preview before being saved as normal games. The CLI imports `.pgn` files, directories, `.gz` and
  `.zip` archives (for example PGN Mentor player/opening collections or TWIC issues).
- **Daily puzzle**: `/puzzles/daily` loads the Lichess puzzle of the day as an **ephemeral game**
  (never saved to SQLite) with the game history, the same board/tutor UI, automatic opponent
  replies and validation of the full solution. Wrong moves are rejected without advancing; the
  analysis panel appears after solving.
- **Import screenshot**: upload a board screenshot (Lichess, Chess.com, etc.), a vision model
  returns the position as FEN, and it loads into an **editable board** in the same new-game flow.
  You can also build the position by hand without AI: drag/click to move pieces freely, add pieces
  from the palette, remove them, clear the board, reset to the initial position, choose who moves,
  and edit the FEN directly.
- **Settings and i18n**: light/dark theme, English/Spanish language, board theme (classic brown,
  tournament green, blue, slate, high contrast), SVG piece set (`cburnett`, `merida`, `chessnut`,
  `fantasy`, `spatial`, `celtic`, `kiwen-suwi`, `firi`, `totoy`), default Stockfish level, and an
  optional per-user LLM API key (kept in browser `localStorage` and sent only with tutor requests).
  All UI labels, routes and pages are in English in code, with translations for Spanish; the
  selected language is also sent to the backend so tutor responses and fallbacks use it.
- **Analysis**: evaluation (from White's perspective), evaluation bar, top 3 moves in SAN with
  their evaluation, depth, and a deep-analysis button. The **Show arrows** button draws the best
  moves on the board with **colors and numbers** (1 green, 2 blue, 3 amber).
- **Tutor**:
  - **3-level hints**: soft (idea), medium (which piece to move, highlighted on the board), and
    solution (exact move with a green arrow).
  - **Move feedback**: after each player move (can be disabled), the engine classifies it (Best
    move, Excellent, Good, Inaccuracy, Mistake, Blunder), shows before/after evaluation, the best
    alternative, and an explanation in the selected language. The *Show arrows on board* button
    draws your move (marked **T**, colored by classification) and the best move (green, marked
    **1**). The evaluation is stored with the move and shown as a mark (★, ✓, ?!, ?, ??) in the
    move list.
  - **Chat**: ask anything about the position; the tutor receives the engine analysis and history,
    and replies are stored per game.
- **History and variations**: browse moves with « ‹ › » or by clicking the move list. Jump to any
  earlier position, see its analysis, and **play a different move**: it is saved as a variation
  while the main line (and any other variations) is preserved. Variations can be nested from any
  point, and the variation switcher lets you move between the main line and each variation.
- **Board arrows and highlights**: last move, check, hint-suggested move, best analysis move, and
  comparison arrows for move feedback.

## Stockfish levels and approximate Elo

The 20 levels (`Skill Level` 0–20) are kept, and the UI shows the approximate Elo equivalent.
Stockfish does not define an official Elo for `Skill Level`, so this is a reference to help pick a
difficulty; level 20 is full strength.

| Level | Label    | Approx. Elo |
| ----- | -------- | ----------- |
| 0     | Beginner | 600         |
| 1     | Beginner | 750         |
| 2     | Beginner | 900         |
| 3     | Beginner | 1050        |
| 4     | Easy     | 1200        |
| 5     | Easy     | 1350        |
| 6     | Easy     | 1500        |
| 7     | Easy     | 1650        |
| 8     | Medium   | 1800        |
| 9     | Medium   | 1950        |
| 10    | Medium   | 2100        |
| 11    | Medium   | 2250        |
| 12    | Hard     | 2400        |
| 13    | Hard     | 2500        |
| 14    | Hard     | 2600        |
| 15    | Hard     | 2700        |
| 16    | Expert   | 2780        |
| 17    | Expert   | 2850        |
| 18    | Expert   | 2920        |
| 19    | Expert   | 3000        |
| 20    | Expert   | 3200+       |

## How the AI works

The tutor combines two layers:

1. **Stockfish** (always): objective calculation of evaluation, best move, and principal lines. If
   no LLM is configured, every feature still works with deterministic explanations generated from
   the engine (including chat).
2. **LLM** (optional): writes pedagogical explanations and recognizes screenshots. Configured with
   OpenAI-compatible environment variables:

```dotenv
LLM_BASE_URL=http://llm-gateway:4010/v1   # in the homelab (internal gateway)
# or direct: https://opencode.ai/inference/openai/v1
LLM_API_KEY=...
LLM_MODEL=fast
LLM_VISION_MODEL=vision
```

Locally, with OpenCode Console, the recommended vision model is `gemini-3.8-flash` (fast and
accurate at reading boards); `deepseek-v4.1-flash` works for text but, as a reasoning model, may
exhaust `LLM_VISION_MAX_TOKENS` with complex screenshots (for example, vertical phone screenshots).

In the homelab, point it at the internal `llm-gateway` (see `~/labs/llm-gateway`), which already
exposes `fast` and `vision` routes with provider API keys stored there. If the LLM fails or is not
configured, the backend falls back to the engine without breaking the experience.

Screenshots are resized in the browser to a maximum of 1800 px (JPEG) before upload. The FEN
returned by the model is normalized and validated on the server; if invalid, the UI shows it for
manual correction.

## Local development

Requirements: Node 26+, Stockfish, and optional LLM API key.

```bash
cd /mnt/storage/Labs/chess-tutor
npm install
cp .env.example .env        # if it does not exist
bin/install-stockfish.sh    # downloads Stockfish to bin/stockfish (GPLv3, not versioned)
npm run dev                 # Node API on :3000 + Vite dev server
```

Open `http://localhost:5173/`. Vite proxies `/api` requests to the Node server on port 3000.

Other commands:

```bash
npm test          # Node test runner, real Stockfish and mocked LLM/vision
npm run build     # builds the frontend to dist/
npm start         # serves the API and built frontend on port 3000
npm run catalog:import -- --source pgnmentor /path/to/file.pgn-or.zip  # index historical PGNs
```

Notes:

- The Stockfish binary is looked up at `STOCKFISH_PATH` (default `bin/stockfish`) and fallbacks
  `/usr/games/stockfish` or `/usr/bin/stockfish` (Debian/Ubuntu package path).
- To enable the AI tutor and screenshot recognition locally, set `LLM_BASE_URL` and `LLM_API_KEY`
  in `.env` (for example, directly to OpenCode Console) and restart the server.
- The SQLite database is created automatically on first start at `DB_DATABASE` (default
  `./data/database.sqlite`).
- UI copy, prompts and user-facing API messages are internationalized in English (default) and
  Spanish (`X-App-Language`); code, comments, tests and documentation are in English.

## API

| Method   | Path                     | Description                                               |
| -------- | ------------------------ | --------------------------------------------------------- |
| `GET`    | `/api/health`            | Engine, LLM and vision availability                       |
| `GET`    | `/api/games`             | List games (including metadata)                           |
| `POST`   | `/api/games`             | Create a game (`moves`, `variations`, `pgn`, `metadata`)  |
| `GET`    | `/api/games/:id`         | Game detail with tutor messages and metadata              |
| `PATCH`  | `/api/games/:id`         | Update title, FEN, moves, variations, metadata, PGN, etc. |
| `DELETE` | `/api/games/:id`         | Delete a game and its messages                            |
| `POST`   | `/api/games/:id/chat`    | Tutor chat for a game                                     |
| `POST`   | `/api/chat`              | Stateless tutor chat (used by the daily puzzle)           |
| `POST`   | `/api/analyze`           | Stockfish analysis                                        |
| `POST`   | `/api/tutor/hint`        | 3-level hint                                              |
| `POST`   | `/api/tutor/explain`     | Classify and explain a move                               |
| `POST`   | `/api/tutor/engine-move` | Stockfish move at a given skill level                     |
| `POST`   | `/api/import/screenshot` | Vision screenshot to FEN (multipart `image`)              |
| `POST`   | `/api/import/remote`     | Fetch Lichess/Chess.com games (`platform`, `mode`, etc.)  |
| `GET`    | `/api/puzzles/daily`     | Lichess daily puzzle as an ephemeral game                 |
| `GET`    | `/api/catalog/search`    | Search catalog (`q`, `year`, `result`, `limit`, `offset`) |
| `GET`    | `/api/catalog/:id`       | Catalog game detail including PGN                         |
| `GET`    | `/up`                    | Health check for containers                               |

The language header `X-App-Language` (`en` default, `es` supported) localizes API messages, hints,
explanations, chat fallbacks and LLM prompts. The optional `X-LLM-API-Key` header overrides the
server LLM key for that request (used by the Settings panel BYOK field).

## Self-hosting

Files included:

| File                          | Role                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------ |
| `Dockerfile`                  | Multi-stage: assets and runtime with `node:26-slim` + Stockfish (Debian apt package) |
| `docker-compose.yml`          | Stack `chess-tutor`, persistent SQLite volume, healthcheck on port 3000              |
| `docker-compose.edge.yml`     | Optional overlay to join an external `edge` Docker network (for reverse proxies)     |
| `.github/workflows/ci.yml`    | Tests, frontend build, and optional deploy webhook                                   |
| `.github/workflows/pages.yml` | Publishes the static project website from `docs/` to GitHub Pages                    |
| `docs/`                       | Static GitHub Pages landing page (HTML/CSS, bundled piece SVGs)                      |

The Node server serves the API, the built Vite SPA (`dist/`) and static files (`public/pieces`,
favicon, robots) on port 3000. It has no built-in authentication, so keep it on a private network
or put it behind an authenticating reverse proxy.

### Docker Compose quick start

1. Clone the repository and create `.env` from `.env.example`.
2. Optional: configure a server-side LLM (or leave the API key empty and let each user enter their
   own key in Settings):
   ```dotenv
   LLM_BASE_URL=http://llm-gateway:4010/v1
   LLM_API_KEY=<your token>
   LLM_MODEL=fast
   LLM_VISION_MODEL=vision
   ```
3. Start the stack:
   ```bash
   docker compose up -d --build
   ```
4. Put your reverse proxy in front of `http://127.0.0.1:3000` or join an external `edge` network
   with `docker compose -f docker-compose.yml -f docker-compose.edge.yml up -d --build`. For a
   path prefix such as `/chess`, build with `VITE_BASE_PATH=/chess/` (the Docker Compose file already
   passes that build arg) and strip the prefix in the proxy. Example Caddy snippet:
   ```caddy
   handle_path /chess/* {
       reverse_proxy chess-tutor:3000
   }
   ```
   Alternatively, serve it at the root of its own hostname with the default `/` base by building
   with `VITE_BASE_PATH=/` and proxying `/` to `chess-tutor:3000`.
5. Optional: protect it with Cloudflare Access, Authelia, or any other access layer. Do not expose
   the container directly to the Internet without authentication.

The `chess-tutor-data` volume keeps the SQLite database between rebuilds. Consistent database
backups are written by `bin/backup-db.sh` to `data/backups/` (run it with the stack up).

The runtime image includes `bin/catalog-import.js` (and `unzip` for `.zip` PGN archives). To import
a collection into the container's SQLite catalog, copy the file into the container and run the
script with the same `DB_DATABASE`:

```bash
docker cp ./Morphy.zip chess-tutor:/tmp/Morphy.zip
docker exec chess-tutor node /app/bin/catalog-import.js --source pgnmentor /tmp/Morphy.zip
```

### Optional CI/deploy webhook

`.github/workflows/ci.yml` runs Node tests and the frontend build on every push/PR. On `main`, the
deploy job calls the `arodu/webhook-deploy@v1` action only if `WEBHOOK_URL` and `WEBHOOK_SECRET`
repository secrets are configured; remove or adapt that job when using another deploy target. In
this homelab it triggers the `homelab-home` panel (mode `build`, health URL
`http://chess-tutor:3000/up`).

`.github/workflows/pages.yml` deploys the static landing page in `docs/` to GitHub Pages on pushes
to `main` that touch `docs/`. In the repository settings, set **Pages → Build and deployment →
Source** to **GitHub Actions** once; the site is then available at
`https://arodu.github.io/chess-tutor/`.

## Structure

```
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
resources/js/
  App.vue, router.js, api.js, chessUtils.js, metadata.js, settings.js, boardThemes.js
  i18n/en.js, i18n/es.js         English (default) and Spanish messages; i18n/index.js
  components/ChessBoard.vue      Board, selection, legal moves, arrows and highlights
  components/SetupBoard.vue      Free editable board for building positions by hand
  components/EvalBar.vue
  components/SettingsModal.vue   Appearance, board/piece set, language, level and BYOK API key
  views/GamesView.vue, NewGameView.vue (create + screenshot/PGN/remote/catalog), GameView.vue
docs/                            GitHub Pages project website (static landing page)
.github/workflows/pages.yml      GitHub Pages deployment workflow
resources/css/app.css            Tailwind v4 styles and light/dark CSS variables
public/pieces/<set>/            SVG piece sets from Lichess (see THIRD-PARTY.md)
bin/install-stockfish.sh         Downloads Stockfish
bin/catalog-import.js            Imports PGN collections into the historical catalog
bin/backup-db.sh                 Consistent SQLite dump (VACUUM INTO) to data/backups/
```

## Decisions and limits

- **No authentication**: access must be handled at the edge or private network. User preferences
  (theme, language, default level and optional LLM API key) live in browser `localStorage`.
- **BYOK**: the optional per-user API key is sent in the `X-LLM-API-Key` request header and used
  instead of the server key for that request; it is never stored in SQLite.
- **SQLite via `node:sqlite`**: enough for personal use; no queues or workers. Engine and LLM calls
  run inside the request; the asynchronous Node server handles concurrent requests, while Stockfish
  runs as a short-lived child process per query.
- **Single source of chess rules**: `chess.js` is used in both the browser and the Node backend.
- **The frontend is the source of truth for legal moves** (`chess.js`) and persists `fen`, `moves`,
  `variations`, `metadata` and `pgn`; the backend validates FEN and uses `chess.js` for SAN/legality
  in hints and explanations. Variations are stored in `games.variations` as
  `{ id, parentId, parentPly, moves }` objects attached to the main line or another variation; the
  main line stays in `games.moves`. Imported game metadata lives in `games.metadata` (JSON object).
- **Daily puzzle is ephemeral**: `GET /api/puzzles/daily` builds an in-memory game object from the
  Lichess API and returns it to the browser; nothing is inserted into `games` or `tutor_messages`.
  Puzzle chat uses the stateless `POST /api/chat` endpoint. The analysis panel and evaluation bar
  stay hidden until the solution is found.
- **Historical catalog**: `catalog_games` stores normalized metadata, tags, PGN text and a
  normalized search column in the same SQLite database (auto-seeded only when empty). The CLI
  importer upserts by content hash, so re-importing the same collection is idempotent.
- **Stockfish** runs in UCI mode with 1 thread and 16 MB hash per query.
- **Screenshots**: board orientation and side to move can be provided manually; the model returns a
  FEN that should always be reviewed in the preview before creating the game.
- **Promotion**: the board currently assumes queen promotion (no piece selector yet).
- **Editable board**: on import, castling rights are derived automatically from king and rook
  squares while editing the board; en passant is stored as `-`.
- Third-party licenses are listed in `THIRD-PARTY.md`.
