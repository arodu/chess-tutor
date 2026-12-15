# Third-party components and licenses

| Component                         | Use in this project                                       | License                                                                  |
| --------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------ |
| Stockfish (UCI engine)            | Position analysis, hints, opponent moves and evaluation   | GPLv3 — https://github.com/official-stockfish/Stockfish                  |
| cburnett pieces (Lichess)        | Piece SVGs in `public/pieces/cburnett/`                   | GPLv3 — https://github.com/lichess-org/lila/tree/master/public/piece     |
| chess.js                          | Chess rules and validation in both frontend and backend   | BSD-2-Clause — https://github.com/jhlywa/chess.js                        |
| Express                           | Node.js HTTP server framework                             | MIT — https://github.com/expressjs/express                               |
| multer                            | Multipart screenshot upload handling                      | MIT — https://github.com/expressjs/multer                                |
| Vue / Vue Router / Vite / Tailwind | Frontend, routing and build                              | MIT                                                                      |
| vue-i18n                          | Frontend internationalization (English/Spanish)           | MIT — https://github.com/intlify/vue-i18n                                |

Stockfish is downloaded to `bin/stockfish` with `bin/install-stockfish.sh` (not versioned) or
installed from system repositories (`apt install stockfish`, path `/usr/games/stockfish`). In Docker
it is installed with the Debian `stockfish` package.

The conversational tutor and screenshot recognition use an external OpenAI-compatible provider
configured through environment variables (`LLM_*`); images and positions are sent to that provider
only when those features are used.
