# Self-hosting

Chess Tutor is designed for self-hosting and has no built-in authentication.
Put it behind your own reverse proxy and access control (Cloudflare Access,
Authelia, or a private network).

## Project files

| File | Role |
| --- | --- |
| `Dockerfile` | Multi-stage: assets and runtime with `node:26-slim` + Stockfish (Debian apt package) |
| `docker-compose.yml` | Stack `chess-tutor`, persistent SQLite volume, healthcheck on port 3000 |
| `docker-compose.edge.yml` | Optional overlay to join an external `edge` Docker network (for reverse proxies) |
| `.github/workflows/ci.yml` | Tests, frontend build, and optional deploy webhook |
| `.github/workflows/pages.yml` | Builds the Zensical documentation and deploys it to GitHub Pages |
| `zensical.toml` | Zensical configuration for the documentation site |
| `docs/` | Zensical Markdown documentation, favicon and site assets |

The Node server serves the API, the built Vite SPA (`dist/`) and static files
(`public/pieces`, favicon, robots) on port 3000. It has no built-in
authentication, so keep it on a private network or put it behind an
authenticating reverse proxy.

## Docker Compose quick start

1. Clone the repository and create `.env` from `.env.example`.
2. Optional: configure a server-side LLM (leave the API key empty to use
   Stockfish and deterministic engine fallbacks only):

    ``` env
    LLM_BASE_URL=http://llm-gateway:4010/v1
    LLM_API_KEY=<your token>
    LLM_MODEL=fast
    LLM_VISION_MODEL=vision
    ```

3. Start the stack:

    ``` sh
    docker compose up -d --build
    ```

4. Put a reverse proxy in front of `http://127.0.0.1:3000` or join an external
   `edge` network with
   `docker compose -f docker-compose.yml -f docker-compose.edge.yml up -d --build`.
   For a path prefix such as `/chess`, build with `VITE_BASE_PATH=/chess/` (the
   Compose file already passes that build arg) and strip the prefix in the proxy.
   Example Caddy snippet:

    ``` caddyfile
    handle_path /chess/* {
        reverse_proxy chess-tutor:3000
    }
    ```

    Alternatively, serve it at the root of its own hostname with the default `/`
    base by building with `VITE_BASE_PATH=/` and proxying `/` to
    `chess-tutor:3000`.

5. Optional: protect it with Cloudflare Access, Authelia, or another access
   layer. Do not expose the container directly to the Internet without
   authentication.

The `chess-tutor-data` volume keeps the SQLite database between rebuilds.
Consistent database backups are written by `bin/backup-db.sh` to
`data/backups/` (run it with the stack up).

## CI and deployment

`.github/workflows/ci.yml` runs Node tests and the frontend build on every
push/PR. On `main`, the deploy job calls the `arodu/webhook-deploy@v1` action
only if `WEBHOOK_URL` and `WEBHOOK_SECRET` repository secrets are configured. In
this homelab it triggers the `homelab-home` panel (mode `build`, health URL
`http://chess-tutor:3000/up`).

`.github/workflows/pages.yml` builds the Zensical documentation from `docs/` and
deploys the generated `site/` directory to GitHub Pages on pushes to `main` that
touch `docs/`, `zensical.toml` or the workflow itself. Set
**Settings → Pages → Build and deployment → Source** to **GitHub Actions** once;
the site is available at https://arodu.github.io/chess-tutor/.
