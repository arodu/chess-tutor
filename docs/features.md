# Features

## New game workspace

One screen for the initial position, custom FEN, screenshot import, PGN
upload/paste, remote Lichess/Chess.com import or historical catalog search.
Play in study mode (move both sides) or against Stockfish with a color and
level 0–20.

From the games view, the **New game** split button starts from the initial
position by default; its dropdown opens the other creation sources directly:
initial position, custom FEN, screenshot import and PGN import.

The top navigation **New game** menu exposes the same creation sources plus
**Quick game**, which creates and opens a game immediately using the defaults
configured in **Settings → Game**: mode (Stockfish or study), color (white,
black or random) and Stockfish level.

## Matching and game endings

Games against Stockfish (and local study games) include **Offer draw** and
**Resign** actions in the game header. Stockfish accepts a draw offer when the
position is roughly balanced and declines otherwise; study games declare a draw
immediately. Local endings are stored in game metadata (`result`,
`termination`) and appear in the game review panel. A draw is also declared
automatically when the same position occurs three times on the played line
(threefold repetition), in addition to checkmate, stalemate, insufficient
material and the fifty-move rule.

## Users and authentication

Authentication is optional and controlled by `AUTH_MODE`:

- `none`: shared space without login; use a private network or edge proxy.
- `password`: local accounts with email + password. Registration can be open
  (`AUTH_REGISTRATION_ENABLED=true`) or disabled, with the owner creating
  member accounts in **Settings → Users**. The first user becomes owner and
  claims existing games.
- `cloudflare_access`: users are identified by the Cloudflare Access email
  header, optionally verifying the Access JWT.
- `oidc`: generic OpenID Connect login (Google, Authentik, Keycloak, etc.)
  with PKCE, state/nonce and verified ID tokens.

The providers live in `server/auth/providers/` behind a common interface, so
additional systems can be added without touching the chess routes. Unknown
`AUTH_MODE` values fail at startup.

Games, variations and tutor chat are isolated per user. When authenticated,
visual/game preferences are stored per user in SQLite (`/api/settings`) and
synced across devices; in `none` mode they remain in browser `localStorage`.
The historical catalog and daily puzzle remain shared.

## Analysis

Analysis is **on demand**: positions are not analyzed automatically after every
move, so Stockfish does not compete with its own engine moves and the game flow
stays fast. The analysis panel starts with no evaluation; use **Analyze
position** to compute the evaluation from White's perspective, the evaluation
bar, the top 3 moves in SAN with evaluation and depth, and board arrows for the
best moves (1 green, 2 blue, 3 amber). Results are cached per position during
the session. Requesting a hint or asking the tutor uses the same Stockfish
analysis and fills the panel with it.

When a saved game ends (or when imported metadata records a result), the
**Game analysis** panel offers an on-demand review of the complete main line:
accuracy and move classification counts for both sides, key moments that jump
to the move on the board, and an AI-written summary when the LLM is configured
(engine metrics are still shown without it). Reviews are cached in SQLite per
game and invalidated if the main line changes.

The **Review player** steps through the analyzed main line automatically. It
pauses on inaccuracies, mistakes and blunders for either side, shows a short
deterministic engine comment with evaluation change and the better move, draws
an arrow to the best move, and waits for **Continue**. Playback speed is
configurable; manual navigation, moving a piece, undo or changing lines stops
the review. The board is locked while the review is playing or paused on a key
moment.

On mobile, the game view is more compact: regular games hide the title/badges
header (available again from the game menu) and use slimmer player bars. When a
game ends, a summary modal shows the winner and reason, the cached classification
counts and accuracy for the user, and a **Review game** shortcut. The mobile
review view shows the current move comment above the board and a horizontal
move strip below it with previous/next navigation, playback controls and the
same key-moment pause. Desktop layouts keep the sidebar review player and
inline game header unchanged.

## Hints and move feedback

- **3-level hints:** soft (idea), medium (which piece to move, highlighted on
  the board) and solution (exact move with a green arrow).
- **Move feedback:** disabled by default to avoid unnecessary LLM calls. It can
  be enabled for new games in **Settings → Game** or toggled for a specific game
  from the Tutor panel. When the server has no LLM configured, the setting is
  disabled and the Tutor panel shows a notice instead of chat. When enabled,
  Stockfish classifies each move as Best move, Excellent, Good, Inaccuracy,
  Mistake or Blunder, showing before/after evaluation, best alternative and an
  explanation in the selected language. Stored with the move and shown in the
  move list. The board can show arrows for your move (`T`) and the best move
  (`1`).

## Tutor chat

Ask anything about the current position; the tutor receives the engine analysis
and history. Replies are stored per game.

## History and variations

Navigate with the move controls or the move list. The move list has three view
modes: single row with horizontal scroll (default), wrapped lines, and a
detailed table with move number, side, SAN, classification, evaluation,
squares and description. Jump to an earlier position, see its analysis, and play
a different move: it becomes a variation while the main line and other
variations are preserved. Variations can be nested and switched from the
variation bar.

## Board and interface display

Six visual themes (Editorial, Nordic, Clay, Botanical, Studio, Riso), each with
light and dark mode; six board themes (classic brown, tournament green, blue,
slate, high contrast, plum) and fourteen SVG piece sets (`cburnett`, `merida`,
`chessnut`, `fantasy`, `spatial`, `celtic`, `kiwen-suwi`, `firi`, `totoy`,
`contrast`, `shapes`, `papercut`, `mono`, `pixel`). Arrows and highlights cover
last move, check, hints, best analysis move and move feedback. When a pawn
reaches the last rank, an overlay on the board offers queen, rook, bishop or
knight for promotion. The **Board** settings tab previews the selected board
theme and piece set on a 2×2 mini board with white and black pieces. In games,
player bars above and below the board show the opponent names from
imported/historical metadata, **Stockfish** for local engine games and the
configured player name (or “User”) for the local side; the name is configurable
in **Settings → Game**. The active side shows the turn on its bar, the side
giving check shows a check badge, and checkmate is shown on the winner’s bar
with a red halo on the losing king and a green halo on the winning king; on a
draw, both kings show a yellow halo. Synthesized Web Audio sounds play for
moves, captures, promotions, check given or received, checkmate, draws, undo,
new games and wrong puzzle moves; they can be muted in **Settings → Game**.

A visual theme can optionally apply its preferred board theme and piece set;
changing the board manually unlinks it and re-checking the option restores the
current theme's defaults.

## Screenshots and editable board

A vision model turns a board screenshot into FEN, loaded into an editable board.
Without AI you can drag/click pieces, add from the palette, remove, clear,
reset, choose who moves and edit FEN directly when using the custom FEN source.
The board status box changes color and icon based on the position validity
(valid, unusual or impossible position).

## Export and downloads

Every game has a **Download** dropdown in the game header:

- **Board image (PNG)** — current position with top/bottom player bars (name,
  Elo/level, side and turn/result badge), title, game metadata footer, board
  theme, piece set, orientation, coordinates, last-move/check highlights and
  visible arrows.
- **PGN** — main line moves and metadata headers (players, event, site, date,
  result, ECO, opening, time control, etc.).
- **FEN** — the current position only.
- **JSON backup** — complete game data including moves, variations, evaluations,
  metadata, PGN and chat messages.

## Import, catalog and puzzle

### PGN import

Paste or upload a `.pgn` file. The game is parsed with `chess.js`, the title is
suggested from the PGN headers, and the game opens on the last move for
step-by-step review and analysis. One game (main line) per import.

### Remote import: Lichess / Chess.com

- Lichess: player's recent games (username + count) or a specific game by
  URL/ID.
- Chess.com: monthly archive (username + year/month).
- Multiple results show a picker. The backend fetches games with a proper
  User-Agent.
- Imported games keep normalized metadata: players, Elo, date, event/site,
  result, opening/ECO, time control/class, variant, termination, accuracies and
  source link. It is shown in the game view and stored in `games.metadata`.

### Historical catalog

- Built-in searchable catalog in SQLite (`catalog_games`), seeded with 19
  classic games from PGN Mentor and extensible with the CLI importer.
- Search by player, event, opening, year or result from *New game → PGN*.
  Selected games load into the PGN preview before being saved as normal games.
- The CLI imports `.pgn` files, directories, `.gz` and `.zip` archives (for
  example PGN Mentor player/opening collections or TWIC issues), upserting by
  content hash so re-imports are idempotent.

``` sh
npm run catalog:import -- --source pgnmentor /path/to/file.pgn-or.zip
```

In Docker, the runtime image includes `bin/catalog-import.js` and `unzip`. Copy a
collection into the container and run the script against the SQLite volume:

``` sh
docker cp ./Morphy.zip chess-tutor:/tmp/Morphy.zip
docker exec chess-tutor node /app/bin/catalog-import.js --source pgnmentor /tmp/Morphy.zip
```

### Daily puzzle

`/puzzles/daily` loads the Lichess puzzle of the day as an **ephemeral game**:
never saved to SQLite. It includes the game history, the same board/tutor UI,
automatic opponent replies and validation of the full solution. Wrong moves are
rejected without advancing; the analysis panel and evaluation bar appear only
after solving. Puzzle chat uses the stateless `POST /api/chat` endpoint. A puzzle
is marked solved when the complete solution line is played, even when the final
position is not checkmate (for example, a winning material or defensive puzzle).

## Installable PWA

Chess Tutor includes a web app manifest and a Workbox service worker so it can
be installed from a supporting browser on desktop or mobile:

- Standalone display with app icons (including a maskable icon), theme color and
  `apple-touch-icon` support.
- Shortcuts for **Games**, **New game** and **Daily puzzle**.
- Automatic service worker updates, precached app shell and static assets
  (themes, piece sets, icons) and an offline SPA fallback.

The app shell loads offline; server-backed features (Stockfish analysis, tutor
chat, imports, game storage and screenshot recognition) still require the
backend connection.
