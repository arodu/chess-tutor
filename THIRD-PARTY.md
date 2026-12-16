# Third-party components and licenses

| Component                           | Use in this project                                          | License                                                 |
| ----------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------- |
| Stockfish (UCI engine)              | Position analysis, hints, opponent moves and evaluation      | GPLv3 — https://github.com/official-stockfish/Stockfish |
| Piece sets (Lichess)                | SVG piece sets in `public/pieces/` and `docs/assets/pieces/` | Free/open licenses (see table below)                    |
| chess.js                            | Chess rules and validation in both frontend and backend      | BSD-2-Clause — https://github.com/jhlywa/chess.js       |
| Express                             | Node.js HTTP server framework                                | MIT — https://github.com/expressjs/express              |
| multer                              | Multipart screenshot upload handling                         | MIT — https://github.com/expressjs/multer               |
| Vue / Vue Router / Vite / Tailwind  | Frontend, routing and build                                  | MIT                                                     |
| vue-i18n                            | Frontend internationalization (English/Spanish)              | MIT — https://github.com/intlify/vue-i18n               |
| @lucide/vue (Lucide)                | Frontend icon set                                            | ISC — https://github.com/lucide-icons/lucide            |
| Font Awesome Free (hand silhouette) | App/favicon icon adapted from hand-holding-droplet           | CC BY 4.0 — https://fontawesome.com/license/free        |

## Piece sets

All piece SVGs were copied from `public/piece/` in the
[lichess-org/lila](https://github.com/lichess-org/lila/tree/master/public/piece) repository and keep
their original licenses and authors (see lila's `COPYING.md`):

| Directory    | Author                                       | License                                                                                                   |
| ------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `cburnett`   | Colin M.L. Burnett                           | GPLv2+ — https://www.gnu.org/licenses/gpl-2.0.txt                                                         |
| `merida`     | Armando Hernandez Marroquin                  | GPLv2+ — https://www.gnu.org/licenses/gpl-2.0.txt                                                         |
| `chessnut`   | Alexis Luengas                               | Apache 2.0 — https://www.apache.org/licenses/LICENSE-2.0                                                  |
| `fantasy`    | Maurizio Monge                               | MIT — https://github.com/maurimo/chess-art/blob/main/LICENSE                                              |
| `spatial`    | Maurizio Monge                               | MIT — https://github.com/maurimo/chess-art/blob/main/LICENSE                                              |
| `celtic`     | Maurizio Monge                               | MIT — https://github.com/maurimo/chess-art/blob/main/LICENSE                                              |
| `kiwen-suwi` | neverRare                                    | CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/                                                  |
| `firi`       | James Faure                                  | CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/                                                  |
| `totoy`      | Kosal Sen                                    | CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/                                                  |
| `contrast`   | Derived from `cburnett` (Colin M.L. Burnett) | GPLv2+ — high-contrast variant with white outlines on dark pieces                                         |
| `pixel`      | therealqtpi                                  | [AGPLv3+](https://www.gnu.org/licenses/agpl-3.0.html)                                                     |
| `mono`       | Thibault Duplessis and Colin M.L. Burnett    | [GPLv2+](https://www.gnu.org/licenses/gpl-2.0.txt) — adapted to white/black contrast variants             |
| `papercut`   | Nikolay Anzarov                              | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) — https://nikoichu.itch.io/                     |
| `shapes`     | flugsio                                      | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) — https://github.com/flugsio/chess_shapes |

## Historical catalog

The bundled seed catalog (`server/seed/catalog.pgn`) contains classic games downloaded from
[PGN Mentor](https://www.pgnmentor.com/files.html), which offers free PGN collections. The importer
script `bin/catalog-import.js` can index additional PGN files/collections (for example PGN Mentor
by player/opening or TWIC issues; TWIC files are free for personal use only, check each source's
terms before redistributing). Chess game moves and headers are stored locally in SQLite for search.

Stockfish is downloaded to `bin/stockfish` with `bin/install-stockfish.sh` (not versioned) or
installed from system repositories (`apt install stockfish`, path `/usr/games/stockfish`). In Docker
it is installed with the Debian `stockfish` package.

The conversational tutor and screenshot recognition use an external OpenAI-compatible provider
configured through environment variables (`LLM_*`); images and positions are sent to that provider
only when those features are used.
