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

## Documentation site

The documentation is built with [Zensical](https://zensical.org/). To preview it
locally:

``` sh
python3 -m venv .venv
source .venv/bin/activate
pip install zensical
zensical serve
```

Open <http://localhost:8000/>. Build the static site into `site/` with
`zensical build` (use `zensical build --clean` after upgrading Zensical or when
the output looks stale).
