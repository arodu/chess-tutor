import test from 'node:test';
import assert from 'node:assert/strict';
import { ServiceError, ValidationError } from '../server/errors.js';
import { t as translate } from '../server/i18n.js';
import { TutorService } from '../server/tutor.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const CHECKMATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const STALEMATE_FEN = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';

function makeAnalysis(overrides = {}) {
    return {
        fen: START_FEN,
        turn: 'w',
        depth: 10,
        best_move: 'e2e4',
        best_move_san: 'e4',
        eval_white: { type: 'cp', value: 50 },
        lines: [
            {
                multipv: 1,
                depth: 10,
                score_white: { type: 'cp', value: 50 },
                pv: ['e2e4', 'e7e5'],
                pv_san: ['e4', 'e5'],
            },
        ],
        status: {
            turn: 'w',
            in_check: false,
            checkmate: false,
            stalemate: false,
            draw: false,
            game_over: false,
        },
        ...overrides,
    };
}

function makeTutor({ analyses = null, bestMoves = null, llm = null } = {}) {
    const stockfish = {
        analyze: async (fen) => {
            if (Array.isArray(analyses)) {
                const index = stockfish.calls.analyze++;
                return typeof analyses[index] === 'function' ? analyses[index](fen) : analyses[index];
            }
            if (typeof analyses === 'function') return analyses(fen);
            return makeAnalysis();
        },
        bestMove: async () => {
            if (Array.isArray(bestMoves)) return bestMoves[stockfish.calls.bestMove++];
            if (typeof bestMoves === 'function') return bestMoves();
            return 'e2e4';
        },
        calls: { analyze: 0, bestMove: 0 },
    };
    const llmClient = llm || {
        textAvailable: () => false,
        visionAvailable: () => false,
        chat: async () => {
            throw new Error('not configured');
        },
    };
    const config = { stockfish: { analysisDepth: 12 }, llm: {} };
    return { tutor: new TutorService(stockfish, llmClient, config), stockfish, llmClient };
}

test('TutorService exposes analysis depth and validates engine moves', async (t) => {
    t.mock.method(console, 'warn', () => {});
    assert.equal(new TutorService({}, {}, { stockfish: {} }).analysisDepth, 12);
    assert.equal(
        new TutorService({}, {}, { stockfish: { analysisDepth: 'bad' } }).analysisDepth,
        12,
    );
    assert.equal(
        new TutorService({}, {}, { stockfish: { analysisDepth: 16 } }).analysisDepth,
        16,
    );

    const gameOver = makeTutor();
    await assert.rejects(
        () => gameOver.tutor.engineMove(CHECKMATE_FEN),
        (error) => error instanceof ServiceError && error.status === 503,
    );

    const noMove = makeTutor({ bestMoves: [null] });
    await assert.rejects(
        () => noMove.tutor.engineMove(START_FEN),
        (error) => error instanceof ServiceError && error.status === 503,
    );

    const badMove = makeTutor({ bestMoves: ['e2e5'] });
    await assert.rejects(
        () => badMove.tutor.engineMove(START_FEN),
        (error) => error instanceof ServiceError && error.status === 503,
    );

    const valid = makeTutor({ bestMoves: ['e2e4'] });
    const result = await valid.tutor.engineMove(START_FEN, 5, 500, 'en');
    assert.equal(result.move.uci, 'e2e4');
    assert.equal(result.move.san, 'e4');
    assert.equal(result.move.from, 'e2');
    assert.equal(result.move.to, 'e4');
    assert.equal(result.move.promotion, null);
    assert.equal(result.fen_after, AFTER_E4);
});

test('TutorService hint covers engine fallback, empty analysis and LLM paths', async (t) => {
    t.mock.method(console, 'warn', () => {});

    const engineTutor = makeTutor();
    const level1 = await engineTutor.tutor.hint(START_FEN, 1, {}, 'en');
    assert.equal(level1.level, 1);
    assert.equal(level1.source, 'engine');
    assert.equal(level1.move, null);
    assert.deepEqual(level1.highlight.squares, []);
    assert.equal(typeof level1.text, 'string');

    const level2 = await engineTutor.tutor.hint(START_FEN, 2, {}, 'en');
    assert.deepEqual(level2.highlight.squares, ['e2']);
    assert.equal(level2.move, null);

    const level3 = await engineTutor.tutor.hint(START_FEN, 3, {}, 'en');
    assert.deepEqual(level3.move, {
        uci: 'e2e4',
        san: 'e4',
        from: 'e2',
        to: 'e4',
    });
    assert.deepEqual(level3.highlight.squares, ['e2', 'e4']);

    const finished = makeTutor({
        analyses: [makeAnalysis({ best_move: null, best_move_san: null })],
    });
    const finishedHint = await finished.tutor.hint(START_FEN, 2, {}, 'en');
    assert.equal(finishedHint.move, null);
    assert.equal(finishedHint.text, translate('en', 'hint.finished'));
    assert.deepEqual(finishedHint.highlight.squares, []);

    const llmCalls = [];
    const llmTutor = makeTutor({
        llm: {
            textAvailable: () => true,
            chat: async (...args) => {
                llmCalls.push(args);
                return '**Idea**: central control';
            },
        },
    });
    const withLlm = await llmTutor.tutor.hint(START_FEN, 1, {}, 'en');
    assert.equal(withLlm.source, 'llm');
    assert.equal(withLlm.text, 'Idea: central control');
    assert.equal(llmCalls[0][2], 220);
    assert.equal(llmCalls[0][3], 0.4);

    const failingLlm = makeTutor({
        llm: {
            textAvailable: () => true,
            chat: async () => {
                throw new Error('llm down');
            },
        },
    });
    const fellBack = await failingLlm.tutor.hint(START_FEN, 3, {}, 'en');
    assert.equal(fellBack.source, 'engine');
});

test('TutorService explainMove classifies moves and uses LLM or fallback explanations', async (t) => {
    t.mock.method(console, 'warn', () => {});

    const illegal = makeTutor();
    await assert.rejects(
        () => illegal.tutor.explainMove(START_FEN, 'e2e5', {}, 'en'),
        (error) => error instanceof ValidationError && error.status === 422,
    );

    const best = makeTutor({
        analyses: [
            makeAnalysis({ best_move: 'e2e4', best_move_san: 'e4', eval_white: { type: 'cp', value: 30 } }),
            makeAnalysis({ turn: 'b', best_move: 'e7e5', best_move_san: 'e5', eval_white: { type: 'cp', value: 20 } }),
        ],
    });
    const bestResult = await best.tutor.explainMove(START_FEN, 'e2e4', { move_history: ['e4'] }, 'en');
    assert.equal(bestResult.classification, 'best');
    assert.equal(bestResult.label, translate('en', 'labels.best'));
    assert.equal(bestResult.played.san, 'e4');
    assert.equal(bestResult.fen_before, START_FEN);
    assert.equal(bestResult.fen_after, AFTER_E4);
    assert.equal(bestResult.best_move.san, 'e4');
    assert.equal(bestResult.source, 'engine');
    assert.equal(typeof bestResult.explanation, 'string');
    assert.equal(bestResult.loss_pawns, 0.1);

    const classificationCases = [
        [0.1, 'excellent'],
        [0.4, 'good'],
        [0.8, 'inaccuracy'],
        [2, 'mistake'],
        [3.5, 'blunder'],
    ];
    for (const [loss, expected] of classificationCases) {
        const beforeValue = 100;
        const tutor = makeTutor({
            analyses: [
                makeAnalysis({
                    best_move: 'd2d4',
                    best_move_san: 'd4',
                    eval_white: { type: 'cp', value: beforeValue },
                }),
                makeAnalysis({
                    turn: 'b',
                    best_move: 'e7e5',
                    best_move_san: 'e5',
                    eval_white: { type: 'cp', value: beforeValue - loss * 100 },
                }),
            ],
        });
        const result = await tutor.tutor.explainMove(START_FEN, 'e2e4', {}, 'en');
        assert.equal(result.classification, expected, `loss ${loss}`);
        assert.equal(result.loss_pawns, loss);
    }

    const llmCalls = [];
    const llmTutor = makeTutor({
        analyses: [
            makeAnalysis({ best_move: 'e2e4' }),
            makeAnalysis({ turn: 'b', eval_white: { type: 'cp', value: 40 } }),
        ],
        llm: {
            textAvailable: () => true,
            chat: async (...args) => {
                llmCalls.push(args);
                return '**Good** `e4`';
            },
        },
    });
    const explained = await llmTutor.tutor.explainMove(START_FEN, 'e2e4', {}, 'en');
    assert.equal(explained.source, 'llm');
    assert.equal(explained.explanation, 'Good e4');
    assert.equal(llmCalls[0][2], 300);
    assert.equal(llmCalls[0][3], 0.4);

    const failingLlm = makeTutor({
        analyses: [makeAnalysis(), makeAnalysis({ turn: 'b' })],
        llm: {
            textAvailable: () => true,
            chat: async () => {
                throw new Error('llm down');
            },
        },
    });
    const fallback = await failingLlm.tutor.explainMove(START_FEN, 'e2e4', {}, 'en');
    assert.equal(fallback.source, 'engine');
    assert.equal(typeof fallback.explanation, 'string');
});

test('TutorService chat keeps filtered history and falls back when LLM is unavailable or fails', async (t) => {
    t.mock.method(console, 'warn', () => {});

    const engineTutor = makeTutor();
    const engineReply = await engineTutor.tutor.chat(
        START_FEN,
        'What should I move?',
        [{ role: 'user', content: 'previous' }],
        { move_history: ['e4', 'e5'] },
        'en',
    );
    assert.equal(engineReply.source, 'engine');
    assert.equal(typeof engineReply.content, 'string');
    assert.ok(engineReply.content.length > 0);

    const calls = [];
    const llmTutor = makeTutor({
        llm: {
            textAvailable: () => true,
            chat: async (messages, model, maxTokens, temperature, lang) => {
                calls.push({ messages, model, maxTokens, temperature, lang });
                return '**Answer**';
            },
        },
    });
    const history = [
        { role: 'system', content: 'skip-system' },
        { role: 'tool', content: 'skip-tool' },
        ...Array.from({ length: 12 }, (_, index) => ({
            role: index % 2 === 0 ? 'user' : 'assistant',
            content: `msg-${index}`,
        })),
    ];
    const llmReply = await llmTutor.tutor.chat(START_FEN, 'Question?', history, {}, 'es');
    assert.equal(llmReply.source, 'llm');
    assert.equal(llmReply.content, 'Answer');
    assert.equal(calls[0].maxTokens, 450);
    assert.equal(calls[0].temperature, 0.4);
    assert.equal(calls[0].lang, 'es');
    assert.equal(calls[0].messages[0].role, 'system');
    assert.ok(!calls[0].messages.some((entry) => entry.content.startsWith('skip-')));
    assert.equal(calls[0].messages.filter((entry) => entry.role !== 'system').length, 11);
    assert.match(calls[0].messages.at(-1).content, /Question\?/);

    const failingLlm = makeTutor({
        llm: {
            textAvailable: () => true,
            chat: async () => {
                throw new Error('chat down');
            },
        },
    });
    const fallback = await failingLlm.tutor.chat(START_FEN, 'Question?', [], {}, 'en');
    assert.equal(fallback.source, 'engine');
    assert.equal(typeof fallback.content, 'string');
});

test('TutorService chat context prioritizes the reviewed move over the next turn', () => {
    const { tutor } = makeTutor();
    const reviewMove = {
        color: 'w',
        san: 'e4',
        uci: 'e2e4',
        classification: 'inaccuracy',
        best_move_san: 'd4',
        best_move_uci: 'd2d4',
        loss_pawns: 0.42,
        fen_before: START_FEN,
    };
    const context = tutor.positionContext(
        AFTER_E4,
        makeAnalysis({ turn: 'b', best_move: 'd7d5', best_move_san: 'd5' }),
        { move_history: ['e4'], review_move: reviewMove },
        null,
        'en',
    );
    assert.match(context, /Reviewed move \(white\): e4 \(e2e4\)\./);
    assert.match(context, /Reviewed move classification: Inaccuracy/);
    assert.match(context, /Engine best alternative to the reviewed move: d4 \(d2d4\)/);
    assert.match(context, /questions such as "this move".*refer to the reviewed move/is);
    assert.match(context, /Last moves \(SAN\): e4\n/);

    const fallback = tutor.fallbackChatAnswer(
        makeAnalysis({ turn: 'b', best_move: 'd7d5', best_move_san: 'd5' }),
        'en',
        { review_move: reviewMove },
    );
    assert.match(fallback, /Reviewed move \(white\): e4 — Inaccuracy/);
    assert.match(fallback, /best alternative was d4/);

    const spanishContext = tutor.positionContext(
        AFTER_E4,
        makeAnalysis({ turn: 'b' }),
        { review_move: reviewMove },
        null,
        'es',
    );
    assert.match(spanishContext, /Jugada revisada \(blancas\): e4/);
    assert.match(spanishContext, /se refieren a la jugada revisada de arriba/);
});

test('TutorService helper methods format text, evaluations, situations and context', () => {
    const { tutor } = makeTutor();

    assert.equal(tutor.cleanLlmText(null), '');
    assert.equal(
        tutor.cleanLlmText('**Bold** __under__ `code`\r\n# Title\r\n- one\r\n* two'),
        'Bold under code\nTitle\n• one\n• two',
    );

    assert.equal(tutor.pieceNameFromSan('O-O', 'en'), translate('en', 'piece.castle'));
    assert.equal(tutor.pieceNameFromSan('Kxe2', 'en'), translate('en', 'piece.king'));
    assert.equal(tutor.pieceNameFromSan('Qd4', 'en'), translate('en', 'piece.queen'));
    assert.equal(tutor.pieceNameFromSan('Ra1', 'en'), translate('en', 'piece.rook'));
    assert.equal(tutor.pieceNameFromSan('Bb5', 'en'), translate('en', 'piece.bishop'));
    assert.equal(tutor.pieceNameFromSan('Nf3', 'en'), translate('en', 'piece.knight'));
    assert.equal(tutor.pieceNameFromSan('e4', 'en'), translate('en', 'piece.pawn'));

    assert.equal(tutor.formatEvalWhite({ type: 'cp', value: 50 }, 'w', 'en'), '+0.50');
    assert.equal(tutor.formatEvalWhite({ type: 'cp', value: -120 }, 'w', 'en'), '-1.20');
    assert.equal(tutor.formatEvalWhite({ type: 'cp', value: 0 }, 'b', 'en'), '0.00');
    assert.equal(
        tutor.formatEvalWhite({ type: 'mate', value: 0 }, 'w', 'en'),
        translate('en', 'eval.mate0_white_mated'),
    );
    assert.equal(
        tutor.formatEvalWhite({ type: 'mate', value: 0 }, 'b', 'en'),
        translate('en', 'eval.mate0_black_mated'),
    );
    assert.equal(
        tutor.formatEvalWhite({ type: 'mate', value: 3 }, 'w', 'en'),
        translate('en', 'eval.mate_white', { value: 3 }),
    );
    assert.equal(
        tutor.formatEvalWhite({ type: 'mate', value: -2 }, 'w', 'en'),
        translate('en', 'eval.mate_black', { value: 2 }),
    );

    assert.equal(tutor.formatSignedPawns(1.5), '+1.50');
    assert.equal(tutor.formatSignedPawns(-2), '-2.00');
    assert.equal(tutor.whiteEvalToNumber({ type: 'cp', value: 125 }, 'w'), 1.25);
    assert.equal(tutor.whiteEvalToNumber({ type: 'mate', value: 0 }, 'w'), -10);
    assert.equal(tutor.whiteEvalToNumber({ type: 'mate', value: 0 }, 'b'), 10);
    assert.equal(tutor.whiteEvalToNumber({ type: 'mate', value: 3 }, 'w'), 9.7);
    assert.equal(tutor.whiteEvalToNumber({ type: 'mate', value: -3 }, 'w'), -9.7);

    assert.equal(
        tutor.sideSituation(makeAnalysis({ eval_white: { type: 'mate', value: 0 }, turn: 'w' }), 'en'),
        translate('en', 'situation.mate_for_black'),
    );
    assert.equal(
        tutor.sideSituation(makeAnalysis({ eval_white: { type: 'mate', value: 0 }, turn: 'b' }), 'en'),
        translate('en', 'situation.mate_for_white'),
    );
    assert.equal(
        tutor.sideSituation(makeAnalysis({ eval_white: { type: 'mate', value: 2 } }), 'en'),
        translate('en', 'situation.clearly_white'),
    );
    assert.equal(
        tutor.sideSituation(makeAnalysis({ eval_white: { type: 'mate', value: -2 } }), 'en'),
        translate('en', 'situation.clearly_black'),
    );
    assert.equal(
        tutor.sideSituation(makeAnalysis({ eval_white: { type: 'cp', value: 20 } }), 'en'),
        translate('en', 'situation.balanced'),
    );
    assert.equal(
        tutor.sideSituation(makeAnalysis({ eval_white: { type: 'cp', value: 80 } }), 'en'),
        translate('en', 'situation.favors_white'),
    );
    assert.equal(
        tutor.sideSituation(makeAnalysis({ eval_white: { type: 'cp', value: -80 } }), 'en'),
        translate('en', 'situation.favors_black'),
    );

    assert.equal(tutor.sameMove('E2E4', 'e2e4'), true);
    assert.equal(tutor.sameMove('a7a8Q', 'a7a8q'), true);
    assert.equal(tutor.sameMove('a7a8', 'a7a8q'), false);
    assert.equal(tutor.sameMove('e2e4', 'd2d4'), false);

    assert.equal(
        tutor
            .fallbackHint(makeAnalysis({ best_move_san: 'O-O', best_move: 'e1g1' }), 1, 'en')
            .toLowerCase()
            .includes(translate('en', 'hint.clue.king').toLowerCase()),
        true,
    );
    for (const [san, uci, clueKey] of [
        ['Qxd4', 'd1d4', 'hint.clue.capture'],
        ['a8=Q', 'a7a8q', 'hint.clue.promotion'],
        ['Rh8+', 'h1h8', 'hint.clue.check'],
        ['e4', 'e2e4', 'hint.clue.default'],
    ]) {
        const text = tutor.fallbackHint(
            makeAnalysis({ best_move_san: san, best_move: uci }),
            1,
            'en',
        );
        assert.match(text.toLowerCase(), new RegExp(translate('en', clueKey).toLowerCase()));
    }

    assert.equal(
        tutor.fallbackExplanation(
            'e4',
            'excellent',
            0.4,
            0.2,
            0.2,
            'd4',
            ['d4', 'd5'],
            'en',
        ).includes(translate('en', 'explain.excellent', {
            san: 'e4',
            label: translate('en', 'labels.excellent').toLowerCase(),
            before: '+0.40',
            after: '+0.20',
        })),
        true,
    );
    assert.equal(
        tutor.fallbackExplanation('d4', 'best', 0.2, 0.2, 0, null, [], 'en'),
        translate('en', 'explain.best', { san: 'd4', after: '+0.20' }),
    );
    assert.match(
        tutor.fallbackExplanation('e4', 'blunder', 1, -2, 3, 'd4', ['d4', 'd5'], 'en'),
        /d4/,
    );
    assert.equal(
        tutor.fallbackChatAnswer(makeAnalysis({ best_move_san: null, eval_white: { type: 'cp', value: 0 } }), 'en'),
        translate('en', 'chat.finished', { eval: '0.00' }),
    );
    assert.equal(
        tutor.fallbackChatAnswer(makeAnalysis(), 'en'),
        translate('en', 'chat.unconfigured', { best: 'e4', eval: '+0.50' }),
    );
});

function gameAnalysisFixture() {
    return [
        makeAnalysis({
            turn: 'w',
            eval_white: { type: 'cp', value: 20 },
            best_move: 'e2e4',
            best_move_san: 'e4',
        }),
        makeAnalysis({
            turn: 'b',
            eval_white: { type: 'cp', value: 30 },
            best_move: 'd7d5',
            best_move_san: 'd5',
        }),
        makeAnalysis({
            turn: 'w',
            eval_white: { type: 'cp', value: 300 },
            best_move: null,
            best_move_san: null,
        }),
    ];
}

const REVIEW_GAME = {
    initial_fen: START_FEN,
    moves: [
        { uci: 'e2e4', san: 'e4' },
        { uci: 'e7e5', san: 'e5' },
    ],
    metadata: {
        white: 'Alice',
        black: 'Bob',
        result: '1-0',
        opening: 'Open Game',
        eco: 'C20',
    },
};

test('TutorService analyzeGame computes accuracy, classifications, key moments and AI summary', async () => {
    const calls = [];
    const { tutor } = makeTutor({
        analyses: gameAnalysisFixture(),
        llm: {
            textAvailable: () => true,
            chat: async (...args) => {
                calls.push(args);
                return '**Great game**';
            },
        },
    });

    assert.equal(new TutorService({}, {}, { stockfish: { analysisDepth: 12 } }).gameAnalysisDepth, 10);
    assert.equal(
        new TutorService({}, {}, { stockfish: { analysisDepth: 12, gameAnalysisDepth: 6 } })
            .gameAnalysisDepth,
        6,
    );
    assert.equal(
        new TutorService({}, {}, { stockfish: { analysisDepth: 12, gameAnalysisDepth: 99 } })
            .gameAnalysisDepth,
        20,
    );
    assert.notEqual(
        tutor.gameFingerprint(REVIEW_GAME),
        tutor.gameFingerprint({
            ...REVIEW_GAME,
            moves: [{ uci: 'd2d4', san: 'd4' }],
        }),
    );

    tutor.config.llm.analysisModel = 'deepseek-v4.1-flash-ultra-fast';
    const progress = [];
    const review = await tutor.analyzeGame(REVIEW_GAME, 'en', (update) => progress.push(update));
    assert.deepEqual(progress[0], { stage: 'stockfish', current: 0, total: 3, percent: 0 });
    assert.ok(progress.some((item) => item.stage === 'stockfish' && item.current === 3 && item.percent === 85));
    assert.ok(progress.some((item) => item.stage === 'summary' && item.percent === 92));
    assert.deepEqual(progress.at(-1), { stage: 'done', current: 3, total: 3, percent: 100 });
    assert.equal(review.version, 1);
    assert.equal(review.fingerprint, tutor.gameFingerprint(REVIEW_GAME));
    assert.equal(review.depth, 10);
    assert.equal(review.move_count, 2);
    assert.equal(review.moves.length, 2);
    assert.equal(review.moves[0].classification, 'best');
    assert.equal(review.moves[0].loss_pawns, 0);
    assert.equal(review.moves[1].classification, 'blunder');
    assert.ok(review.moves[1].loss_pawns > 2);
    assert.equal(review.accuracy.white, 100);
    assert.equal(review.accuracy.black, 0);
    assert.equal(review.counts.white.best, 1);
    assert.equal(review.counts.black.blunder, 1);
    assert.equal(review.key_moments.length, 1);
    assert.equal(review.key_moments[0].san, 'e5');
    assert.equal(review.key_moments[0].ply, 2);
    assert.equal(review.summary, 'Great game');
    assert.equal(review.summary_source, 'llm');
    assert.equal(calls.length, 1);
    assert.match(calls[0][0][1].content, /Alice vs Bob/);
    assert.match(calls[0][0][1].content, /Open Game \(C20\)/);
    assert.match(calls[0][0][1].content, /1\.\.\. e5/);
    assert.equal(calls[0][1], 'deepseek-v4.1-flash-ultra-fast');
    assert.equal(calls[0][2], 450);
    assert.equal(calls[0][4], 'en');
});

test('TutorService analyzeGame handles errors, missing LLM and failing LLM', async (t) => {
    t.mock.method(console, 'warn', () => {});

    const invalid = makeTutor();
    await assert.rejects(
        () => invalid.tutor.analyzeGame({ initial_fen: START_FEN, moves: [] }, 'en'),
        (error) => error instanceof ValidationError && error.status === 422,
    );
    await assert.rejects(
        () =>
            invalid.tutor.analyzeGame(
                { initial_fen: START_FEN, moves: [{ uci: 'e2e5', san: 'e5' }] },
                'en',
            ),
        (error) => error instanceof ValidationError && error.status === 422,
    );
    await assert.rejects(
        () => invalid.tutor.analyzeGame({ initial_fen: 'bad fen', moves: [{ uci: 'e2e4' }] }),
        (error) => error instanceof ValidationError && error.status === 422,
    );

    const noLlm = makeTutor({ analyses: gameAnalysisFixture() });
    const withoutSummary = await noLlm.tutor.analyzeGame(REVIEW_GAME, 'es');
    assert.equal(withoutSummary.summary, null);
    assert.equal(withoutSummary.summary_source, null);
    assert.equal(withoutSummary.moves[0].label, translate('es', 'labels.best'));

    const failingLlm = makeTutor({
        analyses: gameAnalysisFixture(),
        llm: {
            textAvailable: () => true,
            chat: async () => {
                throw new Error('offline');
            },
        },
    });
    const failedSummary = await failingLlm.tutor.analyzeGame(REVIEW_GAME, 'en');
    assert.equal(failedSummary.summary, null);
    assert.equal(failedSummary.summary_source, null);
    assert.equal(failedSummary.move_count, 2);
});

test('TutorService positionContext includes position, state, history and legal moves', () => {
    const { tutor } = makeTutor();
    const analysis = makeAnalysis();

    const playing = tutor.positionContext(
        START_FEN,
        analysis,
        { move_history: ['e4', 'e5'] },
        'line-extra',
        'en',
    );
    assert.match(playing, /e4 e5/);
    assert.match(playing, /line-extra/);
    assert.match(playing, /e2e4|e4/);
    assert.match(playing, /e2e4/);
    const noHistory = tutor.positionContext(START_FEN, analysis, {}, null, 'en');
    assert.match(noHistory, new RegExp(translate('en', 'context.none')));
    assert.match(noHistory, /e4/);

    const blackTurn = tutor.positionContext(
        START_FEN,
        makeAnalysis({ turn: 'b' }),
        {},
        'x',
        'en',
    );
    assert.match(blackTurn, new RegExp(translate('en', 'color.black_cap')));

    for (const [status, stateKey] of [
        [{ checkmate: true, in_check: true, stalemate: false, draw: false }, 'context.checkmate'],
        [{ checkmate: false, in_check: false, stalemate: true, draw: false }, 'context.stalemate'],
        [{ checkmate: false, in_check: false, stalemate: false, draw: true }, 'context.draw'],
    ]) {
        const context = tutor.positionContext(
            START_FEN,
            makeAnalysis({ status }),
            {},
            'x',
            'en',
        );
        assert.match(context, new RegExp(translate('en', stateKey)));
    }

    const checkmateContext = tutor.positionContext(
        CHECKMATE_FEN,
        makeAnalysis({ best_move: null, best_move_san: null, status: undefined }),
        {},
        null,
        'en',
    );
    assert.match(checkmateContext, new RegExp(translate('en', 'context.checkmate')));
    const stalemateContext = tutor.positionContext(
        STALEMATE_FEN,
        makeAnalysis({ status: undefined }),
        {},
        null,
        'en',
    );
    assert.match(stalemateContext, new RegExp(translate('en', 'context.stalemate')));
});
