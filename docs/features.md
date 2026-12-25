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

## Games view

The games list separates saved games into three sections: **Active**
(unfinished local games), **Finished** (completed local games, with their
result and a badge showing whether the game analysis is available) and
**Historical** (imported PGN, Lichess, Chess.com, catalog and screenshot games,
with search and incremental loading). Section chips show the counts and jump to
each group; on mobile they form a single horizontal row and the engine/AI/vision
statuses collapse into one discreet indicator. The **New game** screen keeps
FEN/turn behind **Advanced options** on mobile when not applicable, prioritizes
Camera/Gallery for screenshot import, and defers the board preview until it is
relevant. The server classifies each game and derives missing results from
the final position (including checkmate, draws and threefold repetition), while
marking analysis only when the cached analysis matches the current game moves.

## Matching and game endings

Games against Stockfish (and local study games) include **Offer draw** and
**Resign** actions in the game header. Stockfish accepts a draw offer when the
position is roughly balanced and declines otherwise; study games declare a draw
immediately. Engine-move requests retry automatically on transient network or
gateway errors (including Cloudflare 5xx/530 responses), and if they still fail
the error banner offers a **Retry** action without leaving the game. Local endings are stored in game metadata (`result`,
`termination`), show a result banner above the board, and appear in the game
review panel. A draw is also declared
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
stays fast. On the game screen, the board stays visible above a single tabbed
panel. Active games show **Moves**, **Hint** and **Coach**; once a game is
finished (or imported metadata records a result), **Review** replaces
**Moves** because the review tab already contains the move navigation, so the
tabs are **Review**, **Hint** and **Coach**. On desktop and mobile landscape the
board sits on the left and the same tabbed panel fills the right column; in
mobile portrait the panel sits below the board. Mobile player bars are compact
single-line rows in portrait and landscape; in landscape the tab buttons become
a vertical icon rail on the right edge of the panel. In the **Pista** tab, **Ver
análisis completo de la posición** opens the full engine analysis. The mobile
game header is a single compact row with the logo, title, quick flip/undo
buttons and a `···` menu; the global app header is hidden on game routes on
mobile. On mobile the `···` menu opens a backdrop bottom sheet grouped into
Download, Board, Game and Delete sections; desktop keeps the anchored dropdown.
There is no floating bottom dock.

**Hint** opens directly on the hint view. **Get hint** advances progressively
through the three levels (idea, piece, exact move); requesting a hint also
computes the full position analysis, which appears below the hint in the same
tab (evaluation, best lines, continuations, arrows toggle and per-move feedback
when **Explain my moves** is enabled). The **Skip hint** checkbox inside the tab
hides the hint block and lets hint requests show the analysis directly. The
**Coach** tab is chat only (quick questions in a horizontal chip strip, saved
messages and a bottom composer with safe-area padding) and stays separate from
hints and engine analysis; Hint checkboxes are full-width touch rows. Without an
LLM, hints, Stockfish
analysis and game review keep working; only the Coach composer and AI chat are
disabled.

**Review** loads the on-demand review of the complete main line (cached in
SQLite per game and invalidated when the main line changes). Each
position is analyzed with Stockfish and the played move is compared against the
engine's best move to classify it. Accuracy and move classification counts for
both sides are shown as a table with the players at the sides, plus an optional
AI-written summary, inside the end-of-game analysis modal rather than inline in
the Review tab. The Review tab keeps a **View game analysis** button that opens
the same modal. Player bars keep the player names visible in
review. The current move comment card sits in the Review tab; **X** stops
playback and returns to the final position; comments use short, plain explanations
(inaccuracy, mistake, blunder, better move) instead of technical pawn-loss
numbers. Review controls live in the same tab: **Best** toggles the review
arrows, and the split button handles **Start/Pause/Continue** with a speed menu
(**Normal** 800 ms and **Fast** 350 ms, default) and a **Restart** option that
appears only when the review is not at the starting position. The review strip
provides previous/next navigation and the move list with classifications and
progress; the move list is not duplicated below it (the Moves tab keeps the
full list with marks and best alternatives). While a game review is being
analyzed, the modal shows the **Analyze game** action and a progress bar with
the current Stockfish position and a summary-generation phase. Playback
pauses on inaccuracies, mistakes and blunders for either side, shows the short
deterministic comment, draws the played move with a classification-colored
arrow (yellow for inaccuracies, red for mistakes and blunders) and the best
move as a green arrow (only green when both are the same), and waits for
**Continue**. Manual navigation, moving a piece, undo or changing lines stops
playback; the board is locked while playback is running or paused on a key
moment. When a game ends, a centered modal (desktop and mobile) shows the
winner and reason, the full game-analysis table (accuracy, classification counts
per player and summary), and a **Review game** shortcut. The same modal opens
first when an already-finished game (ended on the board) is reopened from the
games list, and can be reopened from the Review tab. The result banner above the
board also stays available after closing the modal.

## Hints and move feedback

- **3-level hints:** soft (idea), medium (which piece to move, highlighted on
  the board) and solution (exact move with a green arrow).
- **Move feedback:** disabled by default to avoid unnecessary LLM calls. It can
  be enabled for new games in **Settings → Game** or toggled for a specific game
  from the **Hint** tab. When the server has no LLM configured, the setting is
  disabled and the Coach tab shows a notice instead of chat. When enabled,
  Stockfish classifies each move as Best move, Excellent, Good, Inaccuracy,
  Mistake or Blunder, showing before/after evaluation, best alternative and an
  explanation in the selected language. Stored with the move and shown in the
  move list and the Hint tab's position-analysis view. The board can show
  arrows for your move (`T`) and the best move (`1`).

## Tutor chat

Ask anything about the current position; the tutor receives the engine analysis
and history. Replies are stored per game. When the board is showing a reviewed
move (an earlier position or a finished game), the chat payload also includes
the reviewed move, its classification, best alternative and the pre-move FEN,
and `move_history` is scoped to that position instead of using the full game.
Questions such as **“explain this move”** or **“what should I move?”** therefore
refer to the move just reviewed, not to the next side's candidate move.

Each chat question and answer stores the position (FEN) where it was asked and
shows a compact move shortcut (`↗ N`, or `↗ 0` for the initial position) that
jumps the board to that move (switching back to the move position). Hints and
position analysis cards in the Coach feed have the same shortcut. Tutor
responses, hints and game summaries are kept concise server-side (short token
budgets and explicit brevity instructions); very long chat messages collapse
with a **Show more** toggle.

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

Game actions live in the compact `···` menu of the game header on all breakpoints: draw/resign (active games), undo, downloads (PNG, PGN, FEN, JSON backup), flip board, edit title, settings and delete:

Every game has a **Download** option:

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
