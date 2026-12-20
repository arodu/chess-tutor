# Chess Tutor

Personal, self-hosted chess tutor powered by **Stockfish** and an optional OpenAI-compatible LLM.
Node.js 26 + Express + SQLite backend, Vue 3 + Vite + Tailwind frontend, with English/Spanish UI,
six visual themes, board themes, SVG piece sets, variations and a private study workflow.

**Website:** https://arodu.github.io/chess-tutor/
· **Documentation:** https://arodu.github.io/chess-tutor/docs/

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
- Installable PWA with standalone display, app shortcuts and offline app shell.
- Optional screenshot recognition and richer AI explanations via a configurable LLM endpoint.
- Optional multi-user accounts with local email/password login or Cloudflare Access email identity,
  keeping each person's games and chat separate on one self-hosted instance.

## Quick start

**Docker Compose** (recommended for self-hosting):

```bash
git clone https://github.com/arodu/chess-tutor.git
cd chess-tutor
cp .env.example .env   # optional: configure LLM_BASE_URL / LLM_API_KEY
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build
```

Open <http://127.0.0.1:3000/>. The `docker-compose.local.yml` overlay builds
the app for the root path and publishes it only on localhost. For a reverse
proxy under `/chess/`, see the **Self-hosting** documentation.

**Local development** (Node.js 26+ and Stockfish required):

```bash
npm install
cp .env.example .env
bin/install-stockfish.sh
npm run dev
```

Authentication is configured with `AUTH_MODE`:

- `none` (default): shared space, no login. Run it on a private network or behind Cloudflare Access,
  Tailscale or another edge proxy.
- `password`: local email + password accounts. Use `AUTH_REGISTRATION_ENABLED=true` to allow public
  registration, or leave it `false` and create accounts as the owner in **Settings → Users**. The
  first account becomes owner and claims any existing games.
- `cloudflare_access`: identifies users from the email Cloudflare Access sends. Set
  `CLOUDFLARE_ACCESS_TEAM_DOMAIN` and `CLOUDFLARE_ACCESS_AUD` to also verify the Access JWT.
- `oidc`: generic OpenID Connect sign-in (Google, Authentik, Keycloak, etc.) using discovery,
  PKCE, state/nonce and verified ID tokens.

Each user sees only their own games, tutor chat and preferences (settings sync across devices);
the historical catalog and daily puzzle are shared. In `none` mode, preferences stay in the
browser.

## Links

- Full documentation, API reference, configuration, self-hosting and architecture:
  https://arodu.github.io/chess-tutor/
- Source code: https://github.com/arodu/chess-tutor
- Third-party licenses: [THIRD-PARTY.md](THIRD-PARTY.md)
