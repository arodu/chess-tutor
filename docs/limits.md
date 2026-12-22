# Decisions and limits

- **Authentication:** optional via `AUTH_MODE` (`none`, `password`,
  `cloudflare_access`, `oidc`). User accounts, sessions, one-time OIDC states
  and per-user settings live in SQLite; games have a `user_id` and tutor
  messages are isolated through their game. The first user claims existing
  unowned games. No email verification or password-recovery email flow yet; an
  owner can create/reset/delete accounts in **Settings → Users** in `password`
  mode. Authenticated users sync preferences through `/api/settings`; in `none`
  mode they stay in browser `localStorage`.
- **Server-side LLM key:** configured once with `LLM_API_KEY` (and
  `LLM_BASE_URL`, `LLM_MODEL`, `LLM_ANALYSIS_MODEL`, `LLM_VISION_MODEL`) in
  `.env`; there is no per-user key field in the UI.
- **SQLite via `node:sqlite`:** enough for personal use; no queues or workers.
  Engine and LLM calls run inside the request; the asynchronous Node server
  handles concurrent requests while Stockfish runs as a short-lived child
  process per query.
- **Single source of chess rules:** `chess.js` is used in both the browser and
  the Node backend.
- **Frontend is the source of truth for legal moves:** it persists `fen`,
  `moves`, `variations`, `metadata` and `pgn`; the backend validates FEN and
  uses `chess.js` for SAN/legality in hints and explanations. Variations are
  stored in `games.variations` as `{ id, parentId, parentPly, moves }` objects
  attached to the main line or another variation; the main line stays in
  `games.moves`. Imported game metadata lives in `games.metadata` (JSON object).
- **Daily puzzle is ephemeral:** `GET /api/puzzles/daily` builds an in-memory
  game object from the Lichess API and returns it to the browser; nothing is
  inserted into `games` or `tutor_messages`.
- **Historical catalog:** `catalog_games` stores normalized metadata, tags, PGN
  text and a normalized search column in the same SQLite database (auto-seeded
  only when empty). The CLI importer upserts by content hash, so re-importing is
  idempotent.
- **Stockfish runs in UCI mode** with 1 thread and 16 MB hash per query.
- **Screenshots:** board orientation and side to move can be provided manually;
  the model returns a FEN that should always be reviewed in the preview before
  creating the game.
- **Position validation:** the editable board warns or rejects positions that
  are structurally impossible (king counts, pawns on back ranks, impossible
  material/promotions, and pawn-file distributions requiring more captures than
  the opponent has lost).
- **PWA / offline shell:** the production build registers a Workbox service worker that
  precaches the app shell and static assets for offline loading. API calls, Stockfish,
  tutor replies and imports require the server connection.
- **Promotion:** when a pawn reaches the last rank, an in-board picker lets the
  player choose queen, rook, bishop or knight.
- **Editable board:** castling rights are derived automatically from king and
  rook squares while editing; en passant is stored as `-`.
