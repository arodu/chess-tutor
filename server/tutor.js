import { createHash } from 'node:crypto';
import * as ChessHelper from './chess.js';
import { ServiceError, ValidationError } from './errors.js';
import { t } from './i18n.js';

function round2(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function ucfirst(text) {
    const str = String(text ?? '');
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function label(lang, classification) {
    return t(lang, `labels.${classification}`);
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

    get gameAnalysisDepth() {
        const configured = Number(this.config.stockfish?.gameAnalysisDepth);
        if (Number.isFinite(configured) && configured > 0) {
            return Math.max(4, Math.min(20, Math.round(configured)));
        }
        return Math.max(4, Math.min(this.analysisDepth, 10));
    }

    gameFingerprint(game = {}) {
        const moves = Array.isArray(game?.moves) ? game.moves : [];
        const payload = JSON.stringify({
            initial_fen: String(game?.initial_fen ?? ''),
            moves: moves.map((move) => [
                String(
                    move?.uci ||
                        `${move?.from ?? ''}${move?.to ?? ''}${move?.promotion ?? ''}`,
                ),
                String(move?.san ?? ''),
            ]),
        });
        return createHash('sha256').update(payload).digest('hex');
    }

    async analyze(fen, depth = null, multipv = 3, lang = 'en') {
        return this.stockfish.analyze(fen, depth, multipv, lang);
    }

    assessMove(before, after, played) {
        const mover = played.color;
        let beforeForMover = this.whiteEvalToNumber(before.eval_white, before.turn);
        if (mover === 'b') beforeForMover *= -1;
        let afterForMover = this.whiteEvalToNumber(after.eval_white, after.turn);
        if (mover === 'b') afterForMover *= -1;

        const loss = Math.max(0.0, beforeForMover - afterForMover);
        const hasBest = typeof before.best_move === 'string' && before.best_move !== '';
        const isBest = hasBest && this.sameMove(before.best_move, played.uci);

        let classification;
        if (isBest) classification = 'best';
        else if (loss <= 0.15) classification = 'excellent';
        else if (loss <= 0.5) classification = 'good';
        else if (loss <= 1.0) classification = 'inaccuracy';
        else if (loss <= 2.5) classification = 'mistake';
        else classification = 'blunder';

        let bestMove = null;
        if (hasBest) {
            bestMove = {
                uci: before.best_move,
                san: before.best_move_san,
            };
        }
        const bestLine = before.lines?.[0]?.pv_san ?? [];

        return {
            classification,
            loss,
            beforeForMover,
            afterForMover,
            bestMove,
            bestLine,
        };
    }

    async engineMove(fen, skillLevel = 5, movetimeMs = 700, lang = 'en') {
        const positionStatus = ChessHelper.status(fen);
        if (positionStatus.game_over) {
            throw new ServiceError(t(lang, 'game.already_over'));
        }

        const uci = await this.stockfish.bestMove(fen, skillLevel, movetimeMs, lang);
        if (uci === null) {
            throw new ServiceError(t(lang, 'engine.no_legal_move'));
        }

        const applied = ChessHelper.applyUci(fen, uci);
        if (applied === null) {
            throw new ServiceError(t(lang, 'engine.apply_failed'));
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

    async hint(fen, level = 1, context = {}, lang = 'en') {
        const safeLevel = Math.max(1, Math.min(3, Number(level) || 1));
        const analysis = await this.stockfish.analyze(fen, this.analysisDepth, 2, lang);

        if (analysis.best_move_san === null) {
            return {
                level: safeLevel,
                text: t(lang, 'hint.finished'),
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
                const instructions = t(lang, `tutor.hint_instruction_${safeLevel}`);
                const userContent = `${this.positionContext(fen, analysis, context, null, lang)}\n\n${t(lang, 'tutor.task', { instructions })}`;
                text = this.cleanLlmText(
                    await this.callLlm(
                        [
                            { role: 'system', content: t(lang, 'tutor.system_prompt') },
                            { role: 'user', content: userContent },
                        ],
                        220,
                        0.4,
                        lang,
                    ),
                );
                source = 'llm';
            } catch (error) {
                console.warn('LLM hint generation failed:', error.message);
                text = null;
            }
        }

        if (text === null) {
            text = this.fallbackHint(analysis, safeLevel, lang);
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
        if (safeLevel >= 3 && analysis.best_move !== null) {
            highlight.push(analysis.best_move.slice(0, 2));
            highlight.push(analysis.best_move.slice(2, 4));
        } else if (safeLevel === 2 && analysis.best_move !== null) {
            highlight.push(analysis.best_move.slice(0, 2));
        }

        return {
            level: safeLevel,
            text,
            move,
            highlight: { squares: highlight },
            eval_white: analysis.eval_white,
            turn: analysis.turn,
            source,
            analysis,
        };
    }

    async explainMove(fenBefore, uci, context = {}, lang = 'en') {
        const played = ChessHelper.applyUci(fenBefore, uci);
        if (played === null) {
            throw new ValidationError(t(lang, 'move.illegal'));
        }

        const fenAfter = played.fen_after;
        const mover = played.color;
        const depth = this.analysisDepth;

        const before = await this.stockfish.analyze(fenBefore, depth, 3, lang);
        const after = await this.stockfish.analyze(fenAfter, depth, 1, lang);

        const { classification, loss, beforeForMover, afterForMover, bestMove, bestLine } =
            this.assessMove(before, after, played);

        let explanation = null;
        let source = 'engine';

        if (this.llm.textAvailable()) {
            try {
                const moverName = t(lang, mover === 'w' ? 'color.white_lower' : 'color.black_lower');
                let linesText = '';
                for (const [index, line] of (before.lines || []).slice(0, 2).entries()) {
                    const san = (line.pv_san || []).join(' ');
                    const evalText = this.formatEvalWhite(line.score_white, before.turn, lang);
                    linesText += t(lang, 'tutor.line', { n: index + 1, eval: evalText, san });
                }
                const explanationLabel = label(lang, classification);
                const userContent =
                    `${this.positionContext(fenBefore, before, context, linesText, lang)}\n\n` +
                    t(lang, 'tutor.explain_player_move', { color: moverName, san: played.san, uci: played.uci }) +
                    t(lang, 'tutor.result_fen', { fen: fenAfter }) +
                    t(lang, 'tutor.eval_before', {
                        color: moverName,
                        eval: this.formatSignedPawns(beforeForMover),
                    }) +
                    t(lang, 'tutor.eval_after', {
                        color: moverName,
                        eval: this.formatSignedPawns(afterForMover),
                    }) +
                    t(lang, 'tutor.loss', { loss: loss.toFixed(2) }) +
                    t(lang, 'tutor.classification', { label: explanationLabel }) +
                    t(lang, 'tutor.engine_best', { best: bestMove?.san ?? t(lang, 'context.none') }) +
                    '\n' +
                    t(lang, 'tutor.explain_task', { label: explanationLabel.toLowerCase() });
                explanation = this.cleanLlmText(
                    await this.callLlm(
                        [
                            { role: 'system', content: t(lang, 'tutor.system_prompt') },
                            { role: 'user', content: userContent },
                        ],
                        300,
                        0.4,
                        lang,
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
                lang,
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
            label: label(lang, classification),
            loss_pawns: round2(loss),
            eval_before_white: before.eval_white,
            eval_after_white: after.eval_white,
            best_move: bestMove,
            best_line_san: bestLine,
            explanation,
            source,
        };
    }

    async chat(fen, message, history = [], context = {}, lang = 'en') {
        const analysis = await this.stockfish.analyze(fen, this.analysisDepth, 2, lang);
        let source = 'engine';
        let reply = null;

        if (this.llm.textAvailable()) {
            try {
                const messages = [{ role: 'system', content: t(lang, 'tutor.system_prompt') }];
                for (const entry of history.slice(-10)) {
                    if (['user', 'assistant'].includes(entry.role)) {
                        messages.push({ role: entry.role, content: entry.content });
                    }
                }
                messages.push({
                    role: 'user',
                    content:
                        `${this.positionContext(fen, analysis, context, null, lang)}\n\n` +
                        t(lang, 'tutor.question', { message }) +
                        t(lang, 'tutor.chat_task'),
                });
                reply = this.cleanLlmText(await this.callLlm(messages, 450, 0.4, lang));
                source = 'llm';
            } catch (error) {
                console.warn('LLM chat failed:', error.message);
                reply = null;
            }
        }

        if (reply === null) {
            reply = this.fallbackChatAnswer(analysis, lang, context);
        }

        return { content: reply, source, analysis };
    }

    async analyzeGame(game, lang = 'en', onProgress = null) {
        const rawMoves = Array.isArray(game?.moves) ? game.moves : [];
        if (rawMoves.length === 0) {
            throw new ValidationError(t(lang, 'validation.no_moves'));
        }
        const initialFen = ChessHelper.normalizeFen(game?.initial_fen || ChessHelper.START_FEN);
        if (initialFen === null) {
            throw new ValidationError(t(lang, 'validation.invalid_initial_fen'));
        }

        const depth = this.gameAnalysisDepth;
        const positions = [initialFen];
        const playedMoves = [];
        for (const move of rawMoves) {
            const beforeFen = positions[positions.length - 1];
            const uci =
                typeof move?.uci === 'string' && move.uci
                    ? move.uci
                    : `${move?.from ?? ''}${move?.to ?? ''}${move?.promotion ?? ''}`;
            const played = ChessHelper.applyUci(beforeFen, uci);
            if (played === null) {
                throw new ValidationError(t(lang, 'move.illegal'));
            }
            playedMoves.push(played);
            positions.push(played.fen_after);
        }

        const analyses = [];
        const totalPositions = positions.length;
        const report = (update) => {
            if (typeof onProgress === 'function') onProgress(update);
        };
        report({ stage: 'stockfish', current: 0, total: totalPositions, percent: 0 });
        for (let index = 0; index < positions.length; index += 1) {
            analyses.push(await this.stockfish.analyze(positions[index], depth, 1, lang));
            report({
                stage: 'stockfish',
                current: index + 1,
                total: totalPositions,
                percent: Math.round(((index + 1) / totalPositions) * 85),
            });
        }

        const classifications = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];
        const weights = {
            best: 100,
            excellent: 95,
            good: 80,
            inaccuracy: 60,
            mistake: 35,
            blunder: 0,
        };
        const counts = {
            white: Object.fromEntries(classifications.map((key) => [key, 0])),
            black: Object.fromEntries(classifications.map((key) => [key, 0])),
        };
        const weighted = { white: 0, black: 0 };
        const moves = [];
        const keyCandidates = [];

        playedMoves.forEach((played, index) => {
            const before = analyses[index];
            const after = analyses[index + 1];
            const assessment = this.assessMove(before, after, played);
            const side = played.color === 'w' ? 'white' : 'black';
            counts[side][assessment.classification] += 1;
            weighted[side] += weights[assessment.classification];

            const moveNumber =
                Number.parseInt(String(positions[index]).split(' ')[5] ?? '1', 10) || 1;
            const entry = {
                ply: index + 1,
                move_number: moveNumber,
                color: played.color,
                san: played.san,
                uci: played.uci,
                classification: assessment.classification,
                label: label(lang, assessment.classification),
                loss_pawns: round2(assessment.loss),
                best_move: assessment.bestMove,
                eval_before_white: before.eval_white,
                eval_after_white: after.eval_white,
            };
            moves.push(entry);
            if (assessment.classification !== 'best' && assessment.loss > 0) {
                keyCandidates.push(entry);
            }
        });

        const totalFor = (side) =>
            classifications.reduce((sum, key) => sum + counts[side][key], 0);
        const accuracyFor = (side) => {
            const total = totalFor(side);
            return total > 0 ? Math.round(weighted[side] / total) : null;
        };
        const accuracy = { white: accuracyFor('white'), black: accuracyFor('black') };
        const keyMoments = keyCandidates
            .sort((a, b) => b.loss_pawns - a.loss_pawns || a.ply - b.ply)
            .slice(0, 5);

        let summary = null;
        if (this.llm?.textAvailable?.()) {
            try {
                const meta =
                    game.metadata && typeof game.metadata === 'object' ? game.metadata : {};
                const white = meta.white || t(lang, 'color.white_cap');
                const black = meta.black || t(lang, 'color.black_cap');
                const result = meta.result || t(lang, 'context.none');
                const opening =
                    [meta.opening, meta.eco ? `(${meta.eco})` : '']
                        .filter(Boolean)
                        .join(' ') || t(lang, 'context.none');
                const countsText = (side) =>
                    classifications
                        .filter((key) => counts[side][key] > 0)
                        .map((key) => `${t(lang, `labels.${key}`)} ${counts[side][key]}`)
                        .join(', ') || t(lang, 'context.none');
                const keyText =
                    keyMoments
                        .map((moment) => {
                            const number =
                                moment.color === 'b'
                                    ? `${moment.move_number}...`
                                    : `${moment.move_number}.`;
                            const best = moment.best_move?.san
                                ? ` (${moment.best_move.san})`
                                : '';
                            return `${number} ${moment.san} ${moment.label} -${moment.loss_pawns.toFixed(2)}${best}`;
                        })
                        .join('\n') || t(lang, 'context.none');
                const prompt = t(lang, 'game_analysis.task', {
                    white,
                    black,
                    result,
                    opening,
                    white_accuracy: accuracy.white ?? '—',
                    black_accuracy: accuracy.black ?? '—',
                    white_counts: countsText('white'),
                    black_counts: countsText('black'),
                    key_moments: keyText,
                });
                report({ stage: 'summary', current: totalPositions, total: totalPositions, percent: 92 });
                const answer = await this.callLlm(
                    [
                        { role: 'system', content: t(lang, 'game_analysis.system_prompt') },
                        { role: 'user', content: prompt },
                    ],
                    450,
                    0.4,
                    lang,
                    this.config?.llm?.analysisModel || null,
                );
                summary = this.cleanLlmText(answer) || null;
            } catch (error) {
                console.warn('LLM game analysis failed:', error.message);
                summary = null;
            }
        }

        report({ stage: 'done', current: totalPositions, total: totalPositions, percent: 100 });
        return {
            version: 1,
            fingerprint: this.gameFingerprint(game),
            depth,
            analyzed_at: new Date().toISOString(),
            move_count: moves.length,
            accuracy,
            counts,
            moves,
            key_moments: keyMoments,
            summary,
            summary_source: summary ? 'llm' : null,
        };
    }

    async callLlm(messages, maxTokens, temperature, lang = 'en', model = null) {
        return this.llm.chat(messages, model, maxTokens, temperature, lang);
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

    positionContext(fen, analysis, context = {}, extraLines = null, lang = 'en') {
        const positionStatus = analysis.status ?? ChessHelper.status(fen);
        const sideKey = analysis.turn === 'w' ? 'color.white_cap' : 'color.black_cap';
        const turnLabel = t(lang, sideKey);
        const history = context.move_history ?? [];
        const historyText =
            Array.isArray(history) && history.length > 0
                ? history.slice(-16).join(' ')
                : t(lang, 'context.none');

        const legal = ChessHelper.legalMoves(fen);
        const legalSan = legal.slice(0, 45).map((move) => move.san);

        let linesText = extraLines;
        if (linesText === null) {
            linesText = '';
            for (const [index, line] of (analysis.lines || []).slice(0, 3).entries()) {
                const san = (line.pv_san || []).join(' ');
                const evalText = this.formatEvalWhite(line.score_white, analysis.turn, lang);
                linesText += t(lang, 'tutor.line', { n: index + 1, eval: evalText, san });
            }
        }

        let stateKey = 'context.playing';
        if (positionStatus.checkmate) stateKey = 'context.checkmate';
        else if (positionStatus.stalemate) stateKey = 'context.stalemate';
        else if (positionStatus.draw) stateKey = 'context.draw';

        const fullmove = Number.parseInt(fen.split(' ')[5] ?? '1', 10) || 1;
        const bestMoveText = `${analysis.best_move_san ?? t(lang, 'context.none')}${analysis.best_move ? ` (${analysis.best_move})` : ''}`;

        let reviewText = '';
        const review = context.review_move;
        if (review && typeof review === 'object') {
            const reviewColor = t(lang, review.color === 'w' ? 'color.white_lower' : 'color.black_lower');
            const reviewUci = review.uci ? ` (${review.uci})` : '';
            reviewText += t(lang, 'context.review_header');
            reviewText += t(lang, 'context.review_move', {
                color: reviewColor,
                san: review.san,
                uci: reviewUci,
            });
            if (review.fen_before) {
                reviewText += t(lang, 'context.review_before', { fen: review.fen_before });
            }
            if (review.classification && t(lang, `labels.${review.classification}`) !== `labels.${review.classification}`) {
                reviewText += t(lang, 'context.review_classification', {
                    label: t(lang, `labels.${review.classification}`),
                });
            }
            if (review.loss_pawns !== null && review.loss_pawns !== undefined && Number.isFinite(Number(review.loss_pawns))) {
                reviewText += t(lang, 'context.review_loss', {
                    loss: Number(review.loss_pawns).toFixed(2),
                });
            }
            if (review.best_move_san) {
                const bestReviewMove = `${review.best_move_san}${review.best_move_uci ? ` (${review.best_move_uci})` : ''}`;
                reviewText += t(lang, 'context.review_best', { best: bestReviewMove });
            }
            reviewText += t(lang, 'context.review_instruction');
        }

        return (
            t(lang, 'context.header') +
            reviewText +
            t(lang, 'context.fen', { fen }) +
            t(lang, 'context.side', { side: turnLabel }) +
            t(lang, 'context.move_number', { number: fullmove }) +
            t(lang, 'context.in_check', {
                value: positionStatus.in_check ? t(lang, 'context.yes') : t(lang, 'context.no'),
            }) +
            t(lang, 'context.state', { value: t(lang, stateKey) }) +
            t(lang, 'context.last_moves', { history: historyText }) +
            t(lang, 'context.eval', {
                eval: this.formatEvalWhite(analysis.eval_white, analysis.turn, lang),
            }) +
            t(lang, 'context.best_move', { best: bestMoveText }) +
            t(lang, 'context.lines', { lines: linesText }) +
            t(lang, 'context.legal', {
                moves: legalSan.length > 0 ? legalSan.join(', ') : t(lang, 'context.none'),
            })
        );
    }

    fallbackHint(analysis, level, lang = 'en') {
        const bestSan = analysis.best_move_san;
        const uci = analysis.best_move;
        const from = uci.slice(0, 2);
        const to = uci.slice(2, 4);
        const piece = this.pieceNameFromSan(bestSan, lang);
        const evalText = this.formatEvalWhite(analysis.eval_white, analysis.turn, lang);

        if (level === 1) {
            let clueKey = 'hint.clue.default';
            if (bestSan.startsWith('O-O')) clueKey = 'hint.clue.king';
            else if (bestSan.includes('x')) clueKey = 'hint.clue.capture';
            else if (bestSan.includes('=')) clueKey = 'hint.clue.promotion';
            else if (bestSan.includes('+')) clueKey = 'hint.clue.check';

            const clue = ucfirst(t(lang, clueKey));
            return t(lang, 'hint.level1', {
                clue,
                eval: evalText,
                situation: this.sideSituation(analysis, lang),
            });
        }

        if (level === 2) {
            return t(lang, 'hint.level2', { piece, from });
        }

        return t(lang, 'hint.level3', { san: bestSan, from, to, eval: evalText });
    }

    fallbackExplanation(san, classification, before, after, loss, bestSan, bestLine, lang = 'en') {
        const classificationLabel = label(lang, classification).toLowerCase();

        if (classification === 'best') {
            return t(lang, 'explain.best', {
                san,
                after: this.formatSignedPawns(after),
            });
        }

        if (classification === 'excellent') {
            return t(lang, 'explain.excellent', {
                san,
                label: classificationLabel,
                before: this.formatSignedPawns(before),
                after: this.formatSignedPawns(after),
            });
        }

        let text = t(lang, 'explain.other', {
            san,
            label: classificationLabel,
            before: this.formatSignedPawns(before),
            after: this.formatSignedPawns(after),
            loss: loss.toFixed(2),
        });
        if (bestSan !== null) {
            text += t(lang, 'explain.best_was', { best: bestSan });
            if (bestLine.length > 0) {
                text += t(lang, 'explain.with_line', { line: bestLine.slice(0, 6).join(' ') });
            }
            text += '.';
        }
        return text;
    }

    fallbackChatAnswer(analysis, lang = 'en', context = {}) {
        const review = context?.review_move;
        if (review && typeof review === 'object') {
            const color = t(lang, review.color === 'w' ? 'color.white_lower' : 'color.black_lower');
            const label = review.classification ? t(lang, `labels.${review.classification}`) : '';
            if (label && review.best_move_san) {
                return t(lang, 'chat.review_unconfigured_best', {
                    color,
                    san: review.san,
                    label,
                    best: review.best_move_san,
                });
            }
            if (label) {
                return t(lang, 'chat.review_unconfigured', { color, san: review.san, label });
            }
            return t(lang, 'chat.review_unconfigured_plain', { color, san: review.san });
        }

        const bestSan = analysis.best_move_san;
        const evalText = this.formatEvalWhite(analysis.eval_white, analysis.turn, lang);

        if (bestSan === null) {
            return t(lang, 'chat.finished', { eval: evalText });
        }

        return t(lang, 'chat.unconfigured', { best: bestSan, eval: evalText });
    }

    pieceNameFromSan(san, lang = 'en') {
        if (san.startsWith('O-O')) return t(lang, 'piece.castle');
        switch (san[0] ?? '') {
            case 'K':
                return t(lang, 'piece.king');
            case 'Q':
                return t(lang, 'piece.queen');
            case 'R':
                return t(lang, 'piece.rook');
            case 'B':
                return t(lang, 'piece.bishop');
            case 'N':
                return t(lang, 'piece.knight');
            default:
                return t(lang, 'piece.pawn');
        }
    }

    formatEvalWhite(evalWhite, turn, lang = 'en') {
        if (evalWhite.type === 'cp') {
            const pawns = evalWhite.value / 100;
            return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
        }

        const value = evalWhite.value;
        if (value === 0) {
            return t(lang, turn === 'w' ? 'eval.mate0_white_mated' : 'eval.mate0_black_mated');
        }
        return value > 0
            ? t(lang, 'eval.mate_white', { value })
            : t(lang, 'eval.mate_black', { value: Math.abs(value) });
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

    sideSituation(analysis, lang = 'en') {
        const score = analysis.eval_white;
        if (score.type === 'mate') {
            if (score.value === 0) {
                return t(
                    lang,
                    analysis.turn === 'w'
                        ? 'situation.mate_for_black'
                        : 'situation.mate_for_white',
                );
            }
            return t(
                lang,
                score.value > 0 ? 'situation.clearly_white' : 'situation.clearly_black',
            );
        }

        const cp = score.value;
        if (Math.abs(cp) < 40) return t(lang, 'situation.balanced');
        return t(lang, cp > 0 ? 'situation.favors_white' : 'situation.favors_black');
    }

    sameMove(uciA, uciB) {
        const normalize = (uci) =>
            uci.toLowerCase().slice(0, 4) + (uci.length > 4 ? uci[4].toLowerCase() : '');
        return normalize(uciA) === normalize(uciB);
    }
}
