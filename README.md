# Chess Tutor

Personal, self-hosted chess tutor powered by **Stockfish** and an optional OpenAI-compatible LLM.
Node.js 26 + Express + SQLite backend, Vue 3 + Vite + Tailwind frontend, with English/Spanish UI,
six visual themes, board themes, SVG piece sets, variations and a private study workflow.

**Website & full documentation:** https://arodu.github.io/chess-tutor/
· **Docs:** https://arodu.github.io/chess-tutor/documentation.html

## Highlights

- Play or study from the initial position, custom FEN, screenshot, PGN, Lichess/Chess.com or the
  searchable historical catalog.
- Stockfish analysis, 3-level hints, move feedback, board arrows and a chat tutor. Works without an
  LLM thanks to deterministic engine fallbacks.
- Branching variations that keep the main line intact, plus imported game metadata (players, Elo,
  date, event, opening, time control, source link).
- Daily Lichess puzzle as an ephemeral game — never saved to your game list.
- Six visual themes, six board themes, fourteen SVG piece sets, light/dark mode and English/Spanish UI.
- Searchable local historical catalog seeded with classic games; CLI importer for larger PGN
  collections.
- Optional screenshot recognition and richer AI explanations via a configurable LLM endpoint.

## Quick start

**Docker Compose** (recommended for self-hosting):

```bash
git clone https://github.com/arodu/chess-tutor.git
cd chess-tutor
cp .env.example .env   # optional: configure LLM_BASE_URL / LLM_API_KEY
docker compose up -d --build
```

**Local development** (Node.js 26+ and Stockfish required):

```bash
npm install
cp .env.example .env
bin/install-stockfish.sh
npm run dev
```

There is no built-in authentication: run it on a private network or behind an authenticating reverse
proxy such as Cloudflare Access or Authelia.

## Links

- Full documentation, API reference, configuration, self-hosting and architecture:
  https://arodu.github.io/chess-tutor/documentation.html
- Source code: https://github.com/arodu/chess-tutor
- Third-party licenses: [THIRD-PARTY.md](THIRD-PARTY.md)
