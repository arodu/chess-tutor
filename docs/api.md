# API reference

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Engine, LLM and vision availability |
| GET | `/api/games` | List games (including metadata) |
| POST | `/api/games` | Create a game (`moves`, `variations`, `pgn`, `metadata`) |
| GET | `/api/games/:id` | Game detail with tutor messages and metadata |
| PATCH | `/api/games/:id` | Update title, FEN, moves, variations, metadata, PGN, etc. |
| DELETE | `/api/games/:id` | Delete a game and its messages |
| POST | `/api/games/:id/chat` | Tutor chat for a game |
| POST | `/api/chat` | Stateless tutor chat (used by the daily puzzle) |
| POST | `/api/analyze` | Stockfish analysis |
| POST | `/api/tutor/hint` | 3-level hint |
| POST | `/api/tutor/explain` | Classify and explain a move |
| POST | `/api/tutor/engine-move` | Stockfish move at a given skill level |
| POST | `/api/import/screenshot` | Vision screenshot to FEN (multipart `image`) |
| POST | `/api/import/remote` | Fetch Lichess/Chess.com games (`platform`, `mode`, etc.) |
| GET | `/api/puzzles/daily` | Lichess daily puzzle as an ephemeral game |
| GET | `/api/catalog/search` | Search catalog (`q`, `year`, `result`, `limit`, `offset`) |
| GET | `/api/catalog/:id` | Catalog game detail including PGN |
| GET | `/up` | Health check for containers |

The language header `X-App-Language` (`en` default, `es` supported) localizes API
messages, hints, explanations, chat fallbacks and LLM prompts. The LLM key is
configured server-side with `LLM_API_KEY`.
