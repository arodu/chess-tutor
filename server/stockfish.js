import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { ServiceError } from './errors.js';
import * as ChessHelper from './chess.js';

function parseInfoLine(line) {
    if (!line.startsWith('info ')) return null;
    if (line.includes(' lowerbound') || line.includes(' upperbound')) return null;

    const depthMatch = line.match(/\bdepth (\d+)/);
    if (!depthMatch) return null;

    const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
    if (!scoreMatch) return null;

    const pvPosition = line.indexOf(' pv ');
    if (pvPosition === -1) return null;

    const pvString = line.slice(pvPosition + 4).trim();
    if (pvString === '') return null;

    const multipvMatch = line.match(/\bmultipv (\d+)/);
    const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;

    return {
        multipv,
        depth: Number(depthMatch[1]),
        score_type: scoreMatch[1],
        score_value: Number(scoreMatch[2]),
        pv: pvString.split(/\s+/),
    };
}

export class Stockfish {
    constructor(config) {
        this.config = config;
    }

    binaryPath() {
        const candidates = [this.config.stockfish.path, ...(this.config.stockfish.fallbacks || [])];
        for (const candidate of candidates) {
            if (typeof candidate !== 'string' || candidate === '') continue;
            try {
                if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) continue;
                fs.accessSync(candidate, fs.constants.X_OK);
                return candidate;
            } catch {
                // Try the next candidate.
            }
        }
        return null;
    }

    available() {
        return this.binaryPath() !== null;
    }

    async analyze(fen, depth = null, multipv = 3) {
        const safeDepth = Math.max(1, Math.min(24, depth ?? (this.config.stockfish.analysisDepth || 12)));
        const safeMultipv = Math.max(1, Math.min(5, multipv));

        const raw = await this.query(
            fen,
            { MultiPV: safeMultipv, 'Skill Level': 20 },
            `go depth ${safeDepth}`,
            this.config.stockfish.engineTimeout || 25,
        );

        return this.formatAnalysis(fen, raw);
    }

    async bestMove(fen, skillLevel = 5, movetimeMs = 700) {
        const safeSkill = Math.max(0, Math.min(20, skillLevel));
        const safeMovetime = Math.max(100, Math.min(5000, movetimeMs));

        const raw = await this.query(
            fen,
            { MultiPV: 1, 'Skill Level': safeSkill },
            `go movetime ${safeMovetime}`,
            this.config.stockfish.engineTimeout || 25,
        );

        const best = raw.bestmove;
        return best === null || best === '' || best === '(none)' ? null : best;
    }

    query(fen, options, go, timeoutSeconds) {
        const binary = this.binaryPath();
        if (binary === null) {
            return Promise.reject(
                new ServiceError(
                    'Stockfish no está instalado. Configurá STOCKFISH_PATH o ejecutá bin/install-stockfish.sh.',
                ),
            );
        }

        return new Promise((resolve, reject) => {
            let child;
            try {
                child = spawn(binary, [], {
                    cwd: this.config.root,
                    stdio: ['pipe', 'pipe', 'pipe'],
                });
            } catch {
                reject(new ServiceError('No se pudo iniciar Stockfish.'));
                return;
            }

            const info = new Map();
            let buffer = '';
            let bestmove = null;
            let finished = false;
            let settled = false;
            const timeoutMs = Math.max(2000, Number(timeoutSeconds || 25) * 1000);

            const cleanup = () => {
                try {
                    child.stdin.write('quit\n');
                } catch {
                    // Ignore.
                }
                try {
                    child.kill();
                } catch {
                    // Ignore.
                }
            };

            const finish = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                cleanup();
                resolve({
                    info: [...info.values()].sort((a, b) => a.multipv - b.multipv),
                    bestmove,
                });
            };

            const fail = (message) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                cleanup();
                reject(new ServiceError(message));
            };

            const timer = setTimeout(() => {
                fail('El motor de ajedrez tardó demasiado en responder.');
            }, timeoutMs);

            child.on('error', () => fail('No se pudo iniciar Stockfish.'));
            child.stderr.on('data', () => {
                // Drain stderr so the process cannot block on a full pipe.
            });

            child.stdout.on('data', (chunk) => {
                buffer += chunk.toString('utf8');
                let newline = buffer.indexOf('\n');
                while (newline !== -1) {
                    const line = buffer.slice(0, newline).trim();
                    buffer = buffer.slice(newline + 1);
                    newline = buffer.indexOf('\n');
                    if (line === '') continue;

                    if (line.startsWith('bestmove')) {
                        const parts = line.split(/\s+/);
                        bestmove = parts[1] ?? null;
                        finished = true;
                        finish();
                        return;
                    }

                    const parsed = parseInfoLine(line);
                    if (parsed) info.set(parsed.multipv, parsed);
                }
            });

            child.on('close', () => {
                if (settled) return;
                if (finished || bestmove !== null) finish();
                else fail('Stockfish terminó inesperadamente.');
            });

            const commands = [
                'uci',
                'setoption name Threads value 1',
                'setoption name Hash value 16',
            ];
            for (const [name, value] of Object.entries(options)) {
                commands.push(`setoption name ${name} value ${value}`);
            }
            commands.push('isready', `position fen ${fen}`, go);

            try {
                child.stdin.write(`${commands.join('\n')}\n`);
            } catch {
                fail('No se pudo comunicar con Stockfish.');
            }
        });
    }

    formatAnalysis(fen, raw) {
        const turn = ChessHelper.turn(fen);
        const multiplier = turn === 'w' ? 1 : -1;
        const positionStatus = ChessHelper.status(fen);

        const lines = [];
        let maxDepth = 0;
        for (const line of raw.info) {
            maxDepth = Math.max(maxDepth, line.depth);
            lines.push({
                multipv: line.multipv,
                depth: line.depth,
                score_white: {
                    type: line.score_type,
                    value: line.score_value * multiplier,
                },
                pv: line.pv,
                pv_san: ChessHelper.pvToSan(fen, line.pv, 10),
            });
        }

        const bestMove = raw.bestmove === null || raw.bestmove === '(none)' ? null : raw.bestmove;
        let bestMoveSan = null;
        if (bestMove !== null) {
            const applied = ChessHelper.applyUci(fen, bestMove);
            bestMoveSan = applied ? applied.san : null;
        }

        const evalWhite =
            lines[0]?.score_white ??
            (positionStatus.checkmate ? { type: 'mate', value: 0 } : { type: 'cp', value: 0 });

        return {
            fen,
            turn,
            depth: maxDepth,
            best_move: bestMove,
            best_move_san: bestMoveSan,
            eval_white: evalWhite,
            lines,
            status: positionStatus,
        };
    }
}
