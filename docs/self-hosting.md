# Self-hosting

Chess Tutor is designed for self-hosting. Authentication is optional:

- `AUTH_MODE=none` (default): shared space with no login; put it behind a private
  network or an edge proxy such as Cloudflare Access or Authelia.
- `AUTH_MODE=password`: local email + password accounts.
- `AUTH_MODE=cloudflare_access`: identify users from Cloudflare Access headers.
- `AUTH_MODE=oidc`: generic OpenID Connect login (Google, Authentik, Keycloak, etc.).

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
(`public/pieces`, favicon, robots) on port 3000. With `AUTH_MODE=none` it has no
login, so keep it on a private network or put it behind an authenticating
reverse proxy. Use `AUTH_MODE=password` or `AUTH_MODE=cloudflare_access` to
protect it inside the app itself.

## Authentication

Set these variables in `.env`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `AUTH_MODE` | `none` | `none`, `password` or `cloudflare_access` |
| `AUTH_REGISTRATION_ENABLED` | `false` | Allow public registration in `password` mode |
| `AUTH_SESSION_DAYS` | `30` | Session cookie lifetime |
| `AUTH_COOKIE_SECURE` | `auto` | `auto`, `true` or `false`; auto detects HTTPS proxies |
| `CLOUDFLARE_ACCESS_TEAM_DOMAIN` | empty | Team domain used to verify Access JWT (optional) |
| `CLOUDFLARE_ACCESS_AUD` | empty | Application AUD tag used to verify Access JWT (optional) |
| `OIDC_ISSUER_URL` | empty | OIDC issuer URL (discovery at `/.well-known/openid-configuration`) |
| `OIDC_CLIENT_ID` | empty | OIDC client ID |
| `OIDC_CLIENT_SECRET` | empty | OIDC client secret |
| `OIDC_REDIRECT_URI` | derived | Callback URL, e.g. `https://host/chess/api/auth/oidc/callback` |
| `OIDC_SCOPES` | `openid email profile` | OIDC scopes |
| `OIDC_PROVIDER_NAME` | `SSO` | Label shown on the sign-in button |

### `AUTH_MODE=password`

- Users register or sign in with email + password; passwords are hashed with
  Node's `scrypt`, and sessions use an `HttpOnly` cookie stored in SQLite.
- The first registered user becomes `owner` and **automatically claims existing
  games** (those created without a user).
- `AUTH_REGISTRATION_ENABLED=false` disables public sign-up once users exist.
  The owner can create and delete member accounts from **Settings → Users**.
- `AUTH_REGISTRATION_ENABLED=true` allows other people to register themselves.
- Each user sees only their own game list, games and chat; the catalog and
  daily puzzle remain shared.

### `AUTH_MODE=cloudflare_access`

- The app identifies each user by the email Cloudflare Access sends
  (`Cf-Access-Authenticated-User-Email`) and auto-creates their account on
  first visit. The first account becomes owner and claims existing games.
- Access control (which emails can enter) lives in your Cloudflare Access policy.
- **JWT verification (recommended when possible):** if both
  `CLOUDFLARE_ACCESS_TEAM_DOMAIN` (for example `my-team.cloudflareaccess.com`)
  and `CLOUDFLARE_ACCESS_AUD` (the Access application AUD tag) are set, the app
  verifies `Cf-Access-Jwt-Assertion` against Cloudflare's signing certificates
  and takes the email from the verified token. Without those two variables it
  falls back to trusting the email header; in that case make sure the app is
  only reachable through Cloudflare Access (never expose the container
  directly).
- There is no password login form in this mode; manage access/sign-out in
  Cloudflare Access.

### `AUTH_MODE=oidc`

Generic OpenID Connect provider for Google, Authentik, Keycloak, etc.:

- Requires `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET`; startup
  fails if they are missing.
- Uses OIDC discovery, Authorization Code flow with PKCE (S256), `state` and
  `nonce`, verifies the ID token signature against the provider JWKS, audience,
  issuer, expiry and nonce, and falls back to `userinfo_endpoint` if the ID token
  has no email claim.
- The first authenticated email becomes owner and claims existing games;
  subsequent emails become members. OIDC users get a normal app session cookie
  and can sign out locally.
- Set `OIDC_REDIRECT_URI` explicitly when using a path prefix such as `/chess/`.
  `OIDC_PROVIDER_NAME` customizes the button label.
- GitHub is OAuth2 rather than OIDC (no discovery/ID token), so it would need a
  separate OAuth2 provider; Google, Authentik and Keycloak work as OIDC.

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

5. Choose authentication in `.env` (see [Authentication](#authentication)):
   - `AUTH_MODE=none` (default): protect it with Cloudflare Access, Authelia,
     Tailscale, or another edge/network layer. Do not expose the container
     directly to the Internet.
   - `AUTH_MODE=password`: local email/password accounts.
   - `AUTH_MODE=cloudflare_access`: Cloudflare Access email identity, with
     optional JWT verification via `CLOUDFLARE_ACCESS_TEAM_DOMAIN` and
     `CLOUDFLARE_ACCESS_AUD`.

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
