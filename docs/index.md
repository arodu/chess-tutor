# Chess Tutor

Personal, self-hosted chess tutor powered by **Stockfish** and an optional
OpenAI-compatible LLM. Node.js 26 + Express + SQLite backend, Vue 3 + Vite +
Tailwind frontend, with English/Spanish UI, six visual themes, board themes,
SVG piece sets, variations and a private study workflow.

**Website & documentation:** https://arodu.github.io/chess-tutor/
· **Source:** https://github.com/arodu/chess-tutor

## Highlights

- Play or study from the initial position, custom FEN, screenshot, PGN,
  Lichess/Chess.com or the searchable historical catalog.
- Stockfish analysis, 3-level hints, move feedback, board arrows and a chat
  tutor. Works without an LLM thanks to deterministic engine fallbacks.
- Branching variations that keep the main line intact, plus imported game
  metadata (players, Elo, date, event, opening, time control, source link).
- Daily Lichess puzzle as an ephemeral game — never saved to your game list.
- Six visual themes, six board themes, fourteen SVG piece sets, light/dark mode
  and English/Spanish UI.
- Export the current board as PNG, the game as PGN, the position as FEN, or a
  complete JSON backup with variations and chat history.
- Searchable local historical catalog seeded with classic games; CLI importer
  for larger PGN collections.
- Optional screenshot recognition and richer AI explanations via a configurable
  server-side LLM endpoint.

!!! warning "Self-hosted, no built-in authentication"

    Run Chess Tutor on a private network or behind an authenticating reverse proxy
    such as Cloudflare Access or Authelia. Do not expose it directly to the Internet.

## Quick start

=== "Docker Compose"

    ``` sh
    git clone https://github.com/arodu/chess-tutor.git
    cd chess-tutor
    cp .env.example .env   # optional: configure LLM_BASE_URL / LLM_API_KEY
    docker compose up -d --build
    ```

    See [Self-hosting](self-hosting.md) for reverse proxy and CI details.

=== "Local development"

    Requires Node.js 26+ and Stockfish.

    ``` sh
    npm install
    cp .env.example .env
    bin/install-stockfish.sh
    npm run dev
    ```

    Open <http://localhost:5173/>. See
    [Local development](development.md) for tests, builds and the catalog importer.

## Documentation

- [Features](features.md) — study workspace, analysis, hints, variations,
  display options, exports, import, catalog and daily puzzle.
- [AI & Stockfish](ai.md) — engine levels, optional LLM configuration and
  screenshot recognition.
- [Self-hosting](self-hosting.md) — Docker Compose, reverse proxy and deployment.
- [Local development](development.md) — development commands and documentation
  preview workflow.
- [API reference](api.md) — backend endpoints and language header.
- [Project structure](structure.md) — backend, frontend, themes and locales.
- [Themes & languages](extending.md) — extending the visual themes and locales.
- [Decisions & limits](limits.md) — architecture choices and current constraints.
- [Licenses](licenses.md) — third-party components and catalog sources.
