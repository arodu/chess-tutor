import * as ChessHelper from './chess.js';
import { ServiceError, ValidationError } from './errors.js';

const LABELS = {
    best: 'Mejor jugada',
    excellent: 'Excelente',
    good: 'Buena',
    inaccuracy: 'Imprecisión',
    mistake: 'Error',
    blunder: 'Error grave',
};

const SYSTEM_PROMPT = `Sos un tutor de ajedrez para un jugador que quiere aprender. Respondés siempre en español claro, con tono cercano y breve.
Usá notación algebraica (SAN) para las jugadas (por ejemplo: Cf3, Dxf7+, O-O).
Basate en el análisis del motor de ajedrez que se te pasa: no inventes jugadas ni evaluaciones. Si no estás seguro de algo, decilo.
Tu objetivo es que el jugador entienda la idea detrás de las jugadas, no solo que copie la solución.`;

function round2(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function ucfirst(text) {
    const str = String(text ?? '');
    return str.charAt(0).toUpperCase() + str.slice(1);
}

export class TutorService {
    constructor(stockfish, llm, config) {
        this.stockfish = stockfish;
        this.llm = llm;
        this.config = config;
    }

    get analysisDepth() {
        return Number(this.config.stockfish.analysisDepth) || 12;
    }

    async analyze(fen, depth = null, multipv = 3) {
        return this.stockfish.analyze(fen, depth, multipv);
    }

    async engineMove(fen, skillLevel = 5, movetimeMs = 700) {
        const positionStatus = ChessHelper.status(fen);
        if (positionStatus.game_over) {
            throw new ServiceError('La partida ya terminó; no hay jugadas disponibles.');
        }

        const uci = await this.stockfish.bestMove(fen, skillLevel, movetimeMs);
        if (uci === null) {
            throw new ServiceError('El motor no encontró una jugada legal.');
        }

        const applied = ChessHelper.applyUci(fen, uci);
        if (applied === null) {
            throw new ServiceError('No se pudo aplicar la jugada del motor.');
        }

        return {
            move: {
                uci: applied.uci,
                san: applied.san,
                from: applied.from,
                to: applied.to,
                promotion: applied.promotion,
            },
            fen_after: applied.fen_after,
        };
    }

    async hint(fen, level = 1, context = {}) {
        const safeLevel = Math.max(1, Math.min(3, Number(level) || 1));
        const analysis = await this.stockfish.analyze(fen, this.analysisDepth, 2);

        if (analysis.best_move_san === null) {
            return {
                level: safeLevel,
                text: 'La posición ya está terminada; no hay jugadas para sugerir.',
                move: null,
                highlight: { squares: [] },
                eval_white: analysis.eval_white,
                turn: analysis.turn,
                source: 'engine',
            };
        }

        let text = null;
        let source = 'engine';

        if (this.llm.textAvailable()) {
            try {
                const instructions =
                    safeLevel === 1
                        ? 'Nivel 1 (pista suave): NO reveles la jugada exacta ni la casilla de destino. Dale una pista conceptual o una pregunta que lo ayude a encontrar la idea (qué tipo de jugada buscar: captura, jaque, enroque, mejora de pieza, etc.). Máximo 2 oraciones.'
                        : safeLevel === 2
                          ? 'Nivel 2 (pista media): indicá qué pieza conviene mover y desde qué casilla está, pero NO digas la casilla de destino ni el nombre exacto de la jugada. Máximo 2 oraciones.'
                          : 'Nivel 3 (solución): decí la jugada exacta en SAN y explicá en una oración la idea principal. Máximo 2 oraciones.';
                const userContent = `${this.positionContext(fen, analysis, context)}\n\nTarea: ${instructions}`;
                text = this.cleanLlmText(
                    await this.callLlm(
                        [
                            { role: 'system', content: SYSTEM_PROMPT },
                            { role: 'user', content: userContent },
                        ],
                        600,
                        0.4,
                    ),
                );
                source = 'llm';
            } catch (error) {
                console.warn('LLM hint generation failed:', error.message);
                text = null;
            }
        }

        if (text === null) {
            text = this.fallbackHint(analysis, safeLevel);
        }

        let move = null;
        if (safeLevel === 3 && analysis.best_move !== null) {
            move = {
                uci: analysis.best_move,
                san: analysis.best_move_san,
                from: analysis.best_move.slice(0, 2),
                to: analysis.best_move.slice(2, 4),
            };
        }

        const highlight = [];
        if (safeLevel >= 2 && analysis.best_move !== null) {
            highlight.push(analysis.best_move.slice(0, 2));
            if (safeLevel === 3) highlight.push(analysis.best_move.slice(2, 4));
        }

        return {
            level: safeLevel,
            text,
            move,
            highlight: { squares: highlight },
            eval_white: analysis.eval_white,
            turn: analysis.turn,
            source,
        };
    }

    async explainMove(fenBefore, uci, context = {}) {
        const played = ChessHelper.applyUci(fenBefore, uci);
        if (played === null) {
            throw new ValidationError('La jugada no es legal en la posición indicada.');
        }

        const fenAfter = played.fen_after;
        const mover = played.color;
        const depth = this.analysisDepth;

        const before = await this.stockfish.analyze(fenBefore, depth, 3);
        const after = await this.stockfish.analyze(fenAfter, depth, 1);

        let beforeForMover = this.whiteEvalToNumber(before.eval_white, before.turn);
        if (mover === 'b') beforeForMover *= -1;
        let afterForMover = this.whiteEvalToNumber(after.eval_white, after.turn);
        if (mover === 'b') afterForMover *= -1;

        const loss = Math.max(0.0, beforeForMover - afterForMover);
        const isBest = before.best_move !== null && this.sameMove(before.best_move, played.uci);

        let classification;
        if (isBest) classification = 'best';
        else if (loss <= 0.15) classification = 'excellent';
        else if (loss <= 0.5) classification = 'good';
        else if (loss <= 1.0) classification = 'inaccuracy';
        else if (loss <= 2.5) classification = 'mistake';
        else classification = 'blunder';

        let bestMove = null;
        if (before.best_move !== null) {
            bestMove = {
                uci: before.best_move,
                san: before.best_move_san,
            };
        }
        const bestLine = before.lines?.[0]?.pv_san ?? [];

        let explanation = null;
        let source = 'engine';

        if (this.llm.textAvailable()) {
            try {
                const moverName = mover === 'w' ? 'blancas' : 'negras';
                let linesText = '';
                for (const [index, line] of (before.lines || []).slice(0, 2).entries()) {
                    const san = (line.pv_san || []).join(' ');
                    const evalText = this.formatEvalWhite(line.score_white, before.turn);
                    linesText += `Línea ${index + 1} (eval ${evalText}): ${san}\n`;
                }
                const userContent =
                    `${this.positionContext(fenBefore, before, context, linesText)}\n\n` +
                    `Jugada del jugador (${moverName}): ${played.san} (UCI ${played.uci})\n` +
                    `Posición resultante (FEN): ${fenAfter}\n` +
                    `Evaluación antes (perspectiva ${moverName}): ${this.formatSignedPawns(beforeForMover)}\n` +
                    `Evaluación después (perspectiva ${moverName}): ${this.formatSignedPawns(afterForMover)}\n` +
                    `Pérdida estimada: ${loss.toFixed(2)} peones\n` +
                    `Clasificación: ${LABELS[classification]}\n` +
                    `Mejor jugada del motor: ${bestMove?.san ?? 'ninguna'}\n\n` +
                    `Tarea: explicá en 2 o 3 oraciones por qué la jugada del jugador es ${LABELS[classification].toLowerCase()}. Si no fue la mejor, decí cuál era la mejor y qué idea/amenaza tenía. Lenguaje para principiante, sin variantes largas. No uses listas ni markdown.`;
                explanation = this.cleanLlmText(
                    await this.callLlm(
                        [
                            { role: 'system', content: SYSTEM_PROMPT },
                            { role: 'user', content: userContent },
                        ],
                        700,
                        0.4,
                    ),
                );
                source = 'llm';
            } catch (error) {
                console.warn('LLM move explanation failed:', error.message);
                explanation = null;
            }
        }

        if (explanation === null) {
            explanation = this.fallbackExplanation(
                played.san,
                classification,
                beforeForMover,
                afterForMover,
                loss,
                bestMove?.san ?? null,
                bestLine,
            );
        }

        return {
            played: {
                uci: played.uci,
                san: played.san,
                from: played.from,
                to: played.to,
                promotion: played.promotion,
            },
            fen_before: fenBefore,
            fen_after: fenAfter,
            classification,
            label: LABELS[classification],
            loss_pawns: round2(loss),
            eval_before_white: before.eval_white,
            eval_after_white: after.eval_white,
            best_move: bestMove,
            best_line_san: bestLine,
            explanation,
            source,
        };
    }

    async chat(fen, message, history = [], context = {}) {
        const analysis = await this.stockfish.analyze(fen, this.analysisDepth, 2);
        let source = 'engine';
        let reply = null;

        if (this.llm.textAvailable()) {
            try {
                const messages = [{ role: 'system', content: SYSTEM_PROMPT }];
                for (const entry of history.slice(-10)) {
                    if (['user', 'assistant'].includes(entry.role)) {
                        messages.push({ role: entry.role, content: entry.content });
                    }
                }
                messages.push({
                    role: 'user',
                    content:
                        `${this.positionContext(fen, analysis, context)}\n\n` +
                        `Pregunta del jugador: ${message}\n\n` +
                        'Tarea: respondé la pregunta usando el análisis del motor. Sé breve (máximo 4 oraciones o una lista corta). Si pregunta qué mover, podés decir la mejor jugada y explicar por qué.',
                });
                reply = this.cleanLlmText(await this.callLlm(messages, 900, 0.4));
                source = 'llm';
            } catch (error) {
                console.warn('LLM chat failed:', error.message);
                reply = null;
            }
        }

        if (reply === null) {
            reply = this.fallbackChatAnswer(analysis, context);
        }

        return { content: reply, source };
    }

    async callLlm(messages, maxTokens, temperature) {
        return this.llm.chat(messages, null, maxTokens, temperature);
    }

    cleanLlmText(text) {
        let clean = String(text ?? '').replace(/\r\n?/g, '\n');
        clean = clean.replace(/\*\*(.*?)\*\*/gs, '$1');
        clean = clean.replace(/__(.*?)__/gs, '$1');
        clean = clean.replace(/`([^`]*)`/g, '$1');
        clean = clean.replace(/^#{1,6}\s*/gm, '');
        clean = clean.replace(/^(\s*)[-*]\s+/gm, '$1• ');
        return clean.trim();
    }

    positionContext(fen, analysis, context = {}, extraLines = null) {
        const positionStatus = analysis.status ?? ChessHelper.status(fen);
        const turnLabel = analysis.turn === 'w' ? 'blancas' : 'negras';
        const history = context.move_history ?? [];
        const historyText =
            Array.isArray(history) && history.length > 0
                ? history.slice(-16).join(' ')
                : 'ninguna';

        const legal = ChessHelper.legalMoves(fen);
        const legalSan = legal.slice(0, 45).map((move) => move.san);

        let linesText = extraLines;
        if (linesText === null) {
            linesText = '';
            for (const [index, line] of (analysis.lines || []).slice(0, 3).entries()) {
                const san = (line.pv_san || []).join(' ');
                const evalText = this.formatEvalWhite(line.score_white, analysis.turn);
                linesText += `Línea ${index + 1} (eval ${evalText}): ${san}\n`;
            }
        }

        let state = 'en juego';
        if (positionStatus.checkmate) state = 'jaque mate';
        else if (positionStatus.stalemate) state = 'tablas por ahogado';
        else if (positionStatus.draw) state = 'tablas';

        const fullmove = Number.parseInt(fen.split(' ')[5] ?? '1', 10) || 1;

        return (
            'Datos de la posición actual:\n' +
            `FEN: ${fen}\n` +
            `Lado a mover: ${turnLabel}\n` +
            `Número de jugada: ${fullmove}\n` +
            `En jaque: ${positionStatus.in_check ? 'sí' : 'no'}\n` +
            `Estado: ${state}\n` +
            `Últimas jugadas (SAN): ${historyText}\n` +
            `Evaluación del motor (perspectiva de las blancas): ${this.formatEvalWhite(analysis.eval_white, analysis.turn)}\n` +
            `Mejor jugada del motor: ${analysis.best_move_san ?? 'ninguna'}${analysis.best_move ? ` (${analysis.best_move})` : ''}\n` +
            `Líneas principales:\n${linesText}` +
            `Jugadas legales (SAN): ${legalSan.length > 0 ? legalSan.join(', ') : 'ninguna'}`
        );
    }

    fallbackHint(analysis, level) {
        const bestSan = analysis.best_move_san;
        const uci = analysis.best_move;
        const from = uci.slice(0, 2);
        const to = uci.slice(2, 4);
        const piece = this.pieceNameFromSan(bestSan);
        const evalText = this.formatEvalWhite(analysis.eval_white, analysis.turn);

        if (level === 1) {
            let clue = 'fijate qué jugada mejora la ubicación de tus piezas y controla las casillas clave.';
            if (bestSan.startsWith('O-O')) clue = 'tu rey puede estar más seguro si enrocás.';
            else if (bestSan.includes('x')) clue = 'hay una captura que parece convenir; revisá qué pieza podés tomar con ventaja.';
            else if (bestSan.includes('=')) clue = 'un peón está a punto de coronar; mirá esa opción.';
            else if (bestSan.includes('+')) clue = 'buscá un jaque que gane tiempo o mejore tu posición.';

            return `Pista: ${ucfirst(clue)} La evaluación (${evalText}) ${this.sideSituation(analysis)}.`;
        }

        if (level === 2) {
            return `La mejor idea pasa por mover tu ${piece} (está en ${from}). Fijate a qué casilla conviene llevarla.`;
        }

        return `Jugá ${bestSan} (${from}→${to}). Evaluación: ${evalText}.`;
    }

    fallbackExplanation(san, classification, before, after, loss, bestSan, bestLine) {
        const label = LABELS[classification].toLowerCase();

        if (classification === 'best') {
            return `Jugaste ${san}: es la mejor jugada según el motor. La evaluación para vos quedó en ${this.formatSignedPawns(after)}.`;
        }

        if (classification === 'excellent') {
            return `Jugaste ${san}: ${label}. La evaluación para vos pasó de ${this.formatSignedPawns(before)} a ${this.formatSignedPawns(after)}.`;
        }

        let text = `Jugaste ${san}: ${label}. La evaluación para vos pasó de ${this.formatSignedPawns(before)} a ${this.formatSignedPawns(after)} (perdiste ${loss.toFixed(2)} puntos de evaluación; 1.00 equivale a un peón).`;
        if (bestSan !== null) {
            text += ` La mejor era ${bestSan}`;
            if (bestLine.length > 0) {
                text += `, con la línea ${bestLine.slice(0, 6).join(' ')}`;
            }
            text += '.';
        }
        return text;
    }

    fallbackChatAnswer(analysis) {
        const bestSan = analysis.best_move_san;
        const evalText = this.formatEvalWhite(analysis.eval_white, analysis.turn);

        if (bestSan === null) {
            return `La posición ya está terminada (${evalText}). No hay más jugadas para analizar.`;
        }

        return `El tutor conversacional con IA no está configurado, así que respondo con el motor: la mejor jugada es ${bestSan}. La evaluación es ${evalText} (perspectiva de las blancas). Para recibir explicaciones más ricas, configurá LLM_BASE_URL y LLM_API_KEY.`;
    }

    pieceNameFromSan(san) {
        if (san.startsWith('O-O')) return 'enroque';
        switch (san[0] ?? '') {
            case 'K':
                return 'rey';
            case 'Q':
                return 'dama';
            case 'R':
                return 'torre';
            case 'B':
                return 'alfil';
            case 'N':
                return 'caballo';
            default:
                return 'peón';
        }
    }

    formatEvalWhite(evalWhite, turn) {
        if (evalWhite.type === 'cp') {
            const pawns = evalWhite.value / 100;
            return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
        }

        const value = evalWhite.value;
        if (value === 0) {
            return turn === 'w' ? 'M0 (blancas en jaque mate)' : 'M0 (negras en jaque mate)';
        }
        return value > 0 ? `M${value} (mate de las blancas)` : `M${Math.abs(value)} (mate de las negras)`;
    }

    formatSignedPawns(pawns) {
        return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
    }

    whiteEvalToNumber(evalWhite, turn) {
        if (evalWhite.type === 'cp') {
            return evalWhite.value / 100;
        }

        const value = evalWhite.value;
        if (value === 0) {
            const winner = turn === 'w' ? 'b' : 'w';
            return winner === 'w' ? 10.0 : -10.0;
        }

        const magnitude = 10.0 - Math.min(Math.abs(value), 10) * 0.1;
        return value > 0 ? magnitude : -magnitude;
    }

    sideSituation(analysis) {
        const score = analysis.eval_white;
        if (score.type === 'mate') {
            if (score.value === 0) {
                return analysis.turn === 'w' ? 'indica mate para las negras' : 'indica mate para las blancas';
            }
            return score.value > 0 ? 'favorece claramente a las blancas' : 'favorece claramente a las negras';
        }

        const cp = score.value;
        if (Math.abs(cp) < 40) return 'está equilibrada';
        return cp > 0 ? 'favorece a las blancas' : 'favorece a las negras';
    }

    sameMove(uciA, uciB) {
        const normalize = (uci) =>
            uci.toLowerCase().slice(0, 4) + (uci.length > 4 ? uci[4].toLowerCase() : '');
        return normalize(uciA) === normalize(uciB);
    }
}
