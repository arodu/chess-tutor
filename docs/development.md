# Local development

Requirements: Node.js 26+, Stockfish, and optionally an LLM API key.

``` sh
npm install
cp .env.example .env        # if it does not exist
bin/install-stockfish.sh    # downloads Stockfish to bin/stockfish (GPLv3, not versioned)
npm run dev                 # Node API on :3000 + Vite dev server
```

Open <http://localhost:5173/>. Vite proxies `/api` requests to the Node server
on port 3000.

``` sh
npm test                # Node test runner, real Stockfish and mocked LLM/vision
npm run test:coverage   # same suite with a Node coverage report
npm run build           # builds the frontend to dist/
npm start         # serves the API and built frontend on port 3000
npm run catalog:import -- --source pgnmentor /path/to/file.pgn-or-zip  # index historical PGNs
```

- Stockfish is looked up at `STOCKFISH_PATH` (default `bin/stockfish`) with
  fallbacks `/usr/games/stockfish` and `/usr/bin/stockfish` (Debian/Ubuntu
  package path).
- To enable the AI tutor and screenshot recognition locally, set
  `LLM_BASE_URL` and `LLM_API_KEY` in `.env` and restart the server.
- The SQLite database is created automatically on first start at `DB_DATABASE`
  (default `./data/database.sqlite`).
- UI copy, prompts and user-facing API messages are internationalized in English
  (default) and Spanish (`X-App-Language`); code, comments, tests and
  documentation are in English.

## Authentication providers

Each auth system is isolated in `server/auth/providers/<id>.js` and is
registered in `server/auth/index.js` (`DEFAULT_AUTH_PROVIDERS`). A provider
returns an object with:

- `id`: provider/mode name (matches `AUTH_MODE`).
- `protectsApi`: whether other `/api/*` routes require an authenticated user.
- `authenticate(req)`: resolves `{ user, sessionTokenHash }` for each API request.
- `mountRoutes(app)` (optional): mounts its `/api/auth/*` and management routes.

`server/auth/shared.js` holds provider-agnostic primitives (cookies, session
tokens, email helpers, public user projection). To add a provider, create its
module, register it in `DEFAULT_AUTH_PROVIDERS`, and set `AUTH_MODE=<id>`.
Unknown modes fail at startup instead of silently falling back to `none`.
Current providers: `none`, `password`, `cloudflare_access`, `oidc`.

## Landing and documentation site

The public site has two parts:

- `landing/` — static HTML/CSS/JS landing page (hero, features, mobile
  showcase and links to the technical docs). No framework or build step.
- `docs/` — technical documentation written in Markdown and built with
  [Zensical](https://zensical.org/). It is published under `/docs/`.

The GitHub Pages workflow builds Zensical into `site/docs/` and then copies
`landing/` into `site/` so the landing is served at `/` and the docs at `/docs/`.

To preview the documentation locally:

``` sh
python3 -m venv .venv
source .venv/bin/activate
pip install zensical
zensical serve
```

To preview the complete site (landing + docs) with the same layout as
production:

``` sh
zensical build --clean
cp -R landing/. site/
python3 -m http.server 8000 --directory site
```

Open <http://localhost:8000/>. Use `zensical build --clean` after upgrading
Zensical or when the output looks stale.

The landing includes optional privacy-first analytics through Cloudflare Web
Analytics (cookieless). It is disabled by default: to enable it, paste the site
token in the `cf-web-analytics-token` meta tag in `landing/index.html`.
