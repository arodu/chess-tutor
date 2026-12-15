# Chess Tutor

Personal chess tutor powered by AI. Backend **Node.js 26** (Express 5 + built-in `node:sqlite`) and
frontend **Vue 3** (Vite + Tailwind CSS), with **Stockfish** as the analysis engine and an
OpenAI-compatible LLM (text and vision) for explanations and screenshot recognition.

Designed for the homelab (`https://priv.arodu.dev/chess/`), with no built-in authentication: access
is controlled by Cloudflare Access.

## Features

- **Games from scratch**: initial position or custom FEN, study mode (move both sides) or play
  against Stockfish (pick your color and a level 0–20, from beginner to expert, with an approximate
  Elo label per level).
- **Import screenshot**: upload a board screenshot (Lichess, Chess.com, etc.), a vision model
  returns the position as FEN, and it loads into an **editable board**. You can also build the
  position by hand without AI: drag/click to move pieces freely, add pieces from the palette, remove
  them with "Quitar", clear the board, reset to the initial position, choose who moves, and edit the
  FEN directly.
- **Analysis**: evaluation (from White's perspective), evaluation bar, top 3 moves in SAN with
  their evaluation, depth, and a deep-analysis button. The **Show arrows** button draws the best
  moves on the board with **colors and numbers** (1 green, 2 blue, 3 amber).
- **Tutor**:
  - **3-level hints**: soft (idea), medium (which piece to move, highlighted on the board), and
    solution (exact move with a green arrow).
  - **Move feedback**: after each player move (can be disabled), the engine classifies it (Best
    move, Excellent, Good, Inaccuracy, Mistake, Blunder), shows before/after evaluation, the best
    alternative, and an explanation in Spanish. The *Show move arrows* button draws your move
    (marked **T**, colored by classification) and the best move (green, marked **1**). The
    evaluation is stored with the move and shown as a mark (★, ✓, ?!, ?, ??) in the move list.
  - **Chat**: ask anything about the position; the tutor receives the engine analysis and history,
    and replies are stored per game.
- **History and branches**: browse moves with « ‹ › » or by clicking the move list. Jump to any
  earlier position, see its analysis, and **keep playing from there**: moving a piece discards later
  moves and starts a new branch (or use *Seguir jugando desde acá*).
- **Board arrows and highlights**: last move, check, hint-suggested move, best analysis move, and
  comparison arrows for move feedback.

## Stockfish levels and approximate Elo

The 20 levels (`Skill Level` 0–20) are kept, and the UI shows the approximate Elo equivalent.
Stockfish does not define an official Elo for `Skill Level`, so this is a reference to help pick a
difficulty; level 20 is full strength.

| Level | Label        | Approx. Elo |
| ----- | ------------ | ----------- |
| 0     | Principiante | 600         |
| 1     | Principiante | 750         |
| 2     | Principiante | 900         |
| 3     | Principiante | 1050        |
| 4     | Fácil        | 1200        |
| 5     | Fácil        | 1350        |
| 6     | Fácil        | 1500        |
| 7     | Fácil        | 1650        |
| 8     | Medio        | 1800        |
| 9     | Medio        | 1950        |
| 10    | Medio        | 2100        |
| 11    | Medio        | 2250        |
| 12    | Difícil      | 2400        |
| 13    | Difícil      | 2500        |
| 14    | Difícil      | 2600        |
| 15    | Difícil      | 2700        |
| 16    | Experto      | 2780        |
| 17    | Experto      | 2850        |
| 18    | Experto      | 2920        |
| 19    | Experto      | 3000        |
| 20    | Experto      | 3200+       |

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
```

Notes:

- The Stockfish binary is looked up at `STOCKFISH_PATH` (default `bin/stockfish`) and fallbacks
  `/usr/games/stockfish` or `/usr/bin/stockfish` (Debian/Ubuntu package path).
- To enable the AI tutor and screenshot recognition locally, set `LLM_BASE_URL` and `LLM_API_KEY`
  in `.env` (for example, directly to OpenCode Console) and restart the server.
- The SQLite database is created automatically on first start at `DB_DATABASE` (default
  `./data/database.sqlite`).
- UI copy, prompts and user-facing API messages are in Spanish; code, comments, tests and
  documentation are in English.

## API

| Method   | Path                         | Description                                  |
| -------- | ---------------------------- | -------------------------------------------- |
| `GET`    | `/api/health`                | Engine, LLM and vision availability           |
| `GET`    | `/api/games`                 | List games                                    |
| `POST`   | `/api/games`                 | Create a game                                 |
| `GET`    | `/api/games/:id`             | Game detail with tutor messages               |
| `PATCH`  | `/api/games/:id`             | Update title, FEN, moves, PGN, etc.           |
| `DELETE` | `/api/games/:id`             | Delete a game and its messages                |
| `POST`   | `/api/games/:id/chat`        | Tutor chat for a game                         |
| `POST`   | `/api/analyze`               | Stockfish analysis                            |
| `POST`   | `/api/tutor/hint`            | 3-level hint                                  |
| `POST`   | `/api/tutor/explain`         | Classify and explain a move                   |
| `POST`   | `/api/tutor/engine-move`     | Stockfish move at a given skill level         |
| `POST`   | `/api/import/screenshot`     | Vision screenshot to FEN (multipart `image`)  |
| `GET`    | `/up`                        | Health check for containers                   |

## Homelab deploy

Files included:

| File                       | Role                                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------- |
| `Dockerfile`               | Multi-stage: assets with `node:26-slim` and runtime `node:26-slim` + Stockfish (cached homelab image) |
| `docker-compose.yml`       | Stack `chess-tutor`, persistent SQLite volume, healthcheck on port 3000                      |
| `docker-compose.edge.yml`  | Connects the service to the `edge` network with alias `chess-tutor`                          |
| `.github/workflows/ci.yml` | Tests, frontend build, and deploy via the homelab panel webhook                              |

The frontend is built with base `/chess/` (`VITE_BASE_PATH=/chess/`): Vite writes `dist/` and
assets under `/chess/assets/...`. Caddy's `handle_path /chess/*` strips `/chess` before proxying to
the Node server, which serves `dist/` and `public/` static files plus the API. The Node container
listens on port 3000.

Steps in the homelab:

1. Clone the repo at `~/labs/chess-tutor` (for example via GitHub + panel deploys).
2. Create `.env` from `.env.example` and fill in the LLM variables:
   ```dotenv
   DB_DATABASE=/var/lib/chess-tutor/database.sqlite
   STOCKFISH_PATH=/usr/games/stockfish
   LLM_BASE_URL=http://llm-gateway:4010/v1
   LLM_API_KEY=<GATEWAY_TOKEN>
   LLM_MODEL=fast
   LLM_VISION_MODEL=vision
   ```
3. Start the stack:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.edge.yml up -d --build
   ```
4. In `~/edge/caddy/Caddyfile`, inside the `priv.arodu.dev` host routes:
   ```caddy
   handle_path /chess/* {
       reverse_proxy chess-tutor:3000
   }
   ```
   Then restart Caddy:
   ```bash
   cd ~/edge && docker compose restart caddy
   ```
5. Cloudflare Access protects all of `priv.arodu.dev` (single application `homelab-privado`); the
   app has no login of its own.
6. In the `homelab-home` panel, register the app in `build` mode with repo
   `git@github.com:arodu/chess-tutor.git`, compose files `docker-compose.yml,
   docker-compose.edge.yml`, and health URL `http://chess-tutor:3000/up`.

Automatic deploy uses GitHub Actions (`.github/workflows/ci.yml`): it runs Node tests and the
frontend build and, on `main`, calls the panel webhook (`arodu/webhook-deploy@v1`). Configure the
`WEBHOOK_URL` and `WEBHOOK_SECRET` secrets in GitHub with the values shown by the panel app page
(`/home/apps/chess-tutor`). The `chess-tutor-data` volume keeps the SQLite database between rebuilds.
Consistent database backups are written by `bin/backup-db.sh` to `data/backups/` and are integrated
into the homelab-wide backup.

## Structure

```
server/
  index.js                       HTTP server entrypoint and graceful shutdown
  app.js                         Express app, routes, validation, static SPA serving
  config.js                      Environment configuration
  db.js                          SQLite schema and queries (node:sqlite)
  chess.js                       FEN validation/normalization, legal moves, UCI/SAN (chess.js)
  stockfish.js                   UCI client via child_process.spawn (1 thread, 16 MB hash)
  llm.js                         OpenAI-compatible client (text + vision)
  tutor.js                       Hints, move classification, chat, prompts and fallbacks
  screenshot.js                  Vision prompt + JSON/FEN extraction and normalization
  errors.js                      Typed application errors
test/
  api.test.js                    API and tutor tests (real Stockfish, mocked LLM/vision)
resources/js/
  App.vue, router.js, api.js, chessUtils.js
  components/ChessBoard.vue      Board, selection, legal moves, arrows and highlights
  components/SetupBoard.vue      Free editable board for building positions by hand
  components/EvalBar.vue
  views/GamesView.vue, NewGameView.vue, ImportView.vue, GameView.vue
resources/css/app.css            Tailwind v4 styles
public/pieces/cburnett/          Piece SVGs (Lichess, GPLv3)
bin/install-stockfish.sh         Downloads Stockfish
bin/backup-db.sh                 Consistent SQLite dump (VACUUM INTO) to data/backups/
```

## Decisions and limits

- **No authentication**: access is handled by Cloudflare Access at the edge.
- **SQLite via `node:sqlite`**: enough for personal use; no queues or workers. Engine and LLM calls
  run inside the request; the asynchronous Node server handles concurrent requests, while Stockfish
  runs as a short-lived child process per query.
- **Single source of chess rules**: `chess.js` is used in both the browser and the Node backend.
- **The frontend is the source of truth for legal moves** (`chess.js`) and persists `fen`, `moves`
  and `pgn`; the backend validates FEN and uses `chess.js` for SAN/legality in hints and
  explanations.
- **Stockfish** runs in UCI mode with 1 thread and 16 MB hash per query.
- **Screenshots**: board orientation and side to move can be provided manually; the model returns a
  FEN that should always be reviewed in the preview before creating the game.
- **Promotion**: the board currently assumes queen promotion (no piece selector yet).
- **Editable board**: on import, castling rights are derived automatically from king and rook
  squares while editing the board; en passant is stored as `-`.
- Third-party licenses are listed in `THIRD-PARTY.md`.
