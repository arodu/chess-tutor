<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api } from '../api';
import {
    CANDIDATE_ARROW_COLORS,
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_MARKS,
    CLASSIFICATION_STYLES,
    START_FEN,
    buildPgn,
    describeEval,
    describeLine,
    engineLevelShortLabel,
    evalWhiteToPawns,
    formatEval,
    positionStatus,
    spanishSan,
} from '../chessUtils';
import ChessBoard from '../components/ChessBoard.vue';
import EvalBar from '../components/EvalBar.vue';

const props = defineProps({
    id: { type: String, required: true },
});

const router = useRouter();

const game = ref(null);
const loading = ref(true);
const loadError = ref('');
const moves = ref([]);
const viewIndex = ref(0);
const flipped = ref(false);
const arrows = ref([]);
const highlights = ref([]);
const showCandidateArrows = ref(false);
const showNotation = ref(false);
const expandedLines = ref([]);
const activeFeedbackId = ref(null);
const analysis = ref(null);
const analyzing = ref(false);
const hint = ref(null);
const hintLevel = ref(0);
const hintLoading = ref(false);
const feed = ref([]);
const feedEl = ref(null);
const chatInput = ref('');
const chatLoading = ref(false);
const engineThinking = ref(false);
const actionError = ref('');
const feedbackEnabled = ref(true);

const quickQuestions = ['¿Qué debería mover?', '¿Qué amenaza tiene el rival?', '¿Cómo está la posición?'];

try {
    const stored = window.localStorage.getItem('chess-tutor-feedback');
    if (stored !== null) feedbackEnabled.value = stored === '1';
} catch {
    // localStorage unavailable
}

watch(feedbackEnabled, (value) => {
    try {
        window.localStorage.setItem('chess-tutor-feedback', value ? '1' : '0');
    } catch {
        // ignore
    }
});

const sourceLabels = { manual: 'Manual', screenshot: 'Captura', fen: 'FEN' };

const initialFen = computed(() => game.value?.initial_fen || START_FEN);
const userColor = computed(() => game.value?.orientation || 'white');
const boardOrientation = computed(() => {
    const base = game.value?.orientation || 'white';
    if (!flipped.value) return base;
    return base === 'white' ? 'black' : 'white';
});

// Position currently being viewed (may be an earlier move in the history)
const fen = computed(() => {
    if (viewIndex.value > 0 && moves.value[viewIndex.value - 1]) {
        return moves.value[viewIndex.value - 1].fen_after;
    }
    return initialFen.value;
});
const latestFen = computed(() =>
    moves.value.length ? moves.value[moves.value.length - 1].fen_after : initialFen.value,
);
const lastMove = computed(() => {
    if (viewIndex.value === 0) return null;
    const move = moves.value[viewIndex.value - 1];
    return move ? { from: move.from, to: move.to } : null;
});
const isViewingHistory = computed(() => viewIndex.value < moves.value.length);

const status = computed(() => positionStatus(fen.value));
const isGameOver = computed(() => status.value.gameOver);

const movable = computed(() => {
    if (!game.value || isGameOver.value || engineThinking.value) return 'none';
    if (game.value.mode === 'engine') {
        const turnColor = status.value.turn === 'w' ? 'white' : 'black';
        return turnColor === userColor.value ? userColor.value : 'none';
    }
    return 'both';
});

const engineTurn = computed(() => {
    if (!game.value || game.value.mode !== 'engine' || isGameOver.value || isViewingHistory.value) {
        return false;
    }
    const turnColor = status.value.turn === 'w' ? 'white' : 'black';
    return turnColor !== userColor.value;
});

const evalWhite = computed(() => analysis.value?.eval_white || null);
const evalTurn = computed(() => analysis.value?.turn || status.value.turn);
const evalLabel = computed(() => formatEval(evalWhite.value, evalTurn.value));
const evalTextClass = computed(() => {
    if (!evalWhite.value) return 'text-slate-300';
    const pawns = evalWhiteToPawns(evalWhite.value, evalTurn.value);
    if (pawns > 0.35) return 'text-emerald-300';
    if (pawns < -0.35) return 'text-rose-300';
    return 'text-slate-100';
});

const candidateLines = computed(() => {
    const currentFen = fen.value;
    return (analysis.value?.lines || []).slice(0, 3).map((line) => ({
        ...line,
        described: describeLine(currentFen, line.pv, 7),
    }));
});
const candidateArrows = computed(() =>
    candidateLines.value
        .filter((line) => line.pv?.[0])
        .map((line, index) => ({
            from: line.pv[0].slice(0, 2),
            to: line.pv[0].slice(2, 4),
            color: CANDIDATE_ARROW_COLORS[index] || '#94a3b8',
            label: String(index + 1),
        })),
);

const turnLabel = computed(() => (status.value.turn === 'w' ? 'Blancas' : 'Negras'));

const banner = computed(() => {
    if (!status.value.gameOver) return null;
    if (status.value.checkmate) {
        const winner = status.value.turn === 'w' ? 'negras' : 'blancas';
        return `Jaque mate. Ganaron las ${winner}.`;
    }
    if (status.value.stalemate) return 'Tablas por ahogado.';
    return 'Tablas.';
});

const hintButtonLabel = computed(() => {
    if (hintLoading.value) return 'Pensando…';
    if (hintLevel.value === 0) return 'Pedir pista';
    if (hintLevel.value === 1) return 'Más concreto';
    if (hintLevel.value === 2) return 'Decime la jugada';
    return 'Nueva pista';
});

const movePairs = computed(() => {
    if (!game.value) return [];
    const startFull = parseInt((initialFen.value || '').split(' ')[5] || '1', 10) || 1;
    const pairs = [];
    let number = startFull;
    let pendingWhite = null;

    moves.value.forEach((move, index) => {
        if (move.color === 'w') {
            pendingWhite = { move, index };
        } else if (pendingWhite !== null) {
            pairs.push({ n: number, w: pendingWhite, b: { move, index } });
            pendingWhite = null;
            number++;
        } else {
            pairs.push({ n: number, w: null, b: { move, index } });
            number++;
        }
    });
    if (pendingWhite !== null) pairs.push({ n: number, w: pendingWhite, b: null });

    return pairs;
});

onMounted(load);

function newMoveUid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function feedbackItemFromMove(move) {
    return {
        kind: 'feedback',
        id: `fb-${move.uid}`,
        moveUid: move.uid,
        loading: false,
        error: null,
        result: move.evaluation,
        san: move.san,
    };
}

async function load() {
    loading.value = true;
    loadError.value = '';
    try {
        const data = await api.getGame(props.id);
        game.value = data;
        const loadedMoves = Array.isArray(data.moves) ? data.moves : [];
        moves.value = loadedMoves.map((move, index) => ({
            ...move,
            uid: move.uid || `legacy-${data.id}-${index}-${move.uci || move.san}`,
        }));
        viewIndex.value = moves.value.length;

        const feedbackItems = moves.value.filter((move) => move.evaluation).map(feedbackItemFromMove);
        const chatItems = (data.messages || []).map((m) => ({
            kind: 'chat',
            id: m.id,
            role: m.role,
            content: m.content,
            source: null,
        }));
        feed.value = [...feedbackItems, ...chatItems];

        loading.value = false;
        scrollFeed();
        autoAnalyze();
        if (game.value.mode === 'engine') {
            await maybeEngineMove();
        }
    } catch (e) {
        loadError.value = e.message;
        loading.value = false;
    }
}

function scrollFeed() {
    nextTick(() => {
        if (feedEl.value) feedEl.value.scrollTop = feedEl.value.scrollHeight;
    });
}

function toggleFeedback(on) {
    feedbackEnabled.value = on;
}

function classStyle(classification) {
    return (CLASSIFICATION_STYLES[classification] || CLASSIFICATION_STYLES.good).classes;
}

function classMark(classification) {
    return CLASSIFICATION_MARKS[classification] || '';
}

function classArrowColor(classification) {
    return CLASSIFICATION_ARROW_COLORS[classification] || '#f59e0b';
}

function candidateColor(index) {
    return CANDIDATE_ARROW_COLORS[index] || '#94a3b8';
}

function evalText(evalValue) {
    return formatEval(evalValue, 'w');
}

function spanishLine(list) {
    return (list || []).map(spanishSan).join(' ');
}

function toggleLine(index) {
    if (expandedLines.value.includes(index)) {
        expandedLines.value = expandedLines.value.filter((i) => i !== index);
    } else {
        expandedLines.value = [...expandedLines.value, index];
    }
}

let analysisSeq = 0;

async function runAnalysis(depth = 12, multipv = 3, reportError = false) {
    if (!game.value) return;
    const seq = ++analysisSeq;
    const targetFen = fen.value;
    analyzing.value = true;
    try {
        const res = await api.analyze({ fen: targetFen, depth, multipv });
        if (seq === analysisSeq && targetFen === fen.value) {
            analysis.value = res;
        }
    } catch (e) {
        if (reportError) {
            actionError.value = `No se pudo analizar la posición: ${e.message}`;
        }
    } finally {
        if (seq === analysisSeq) {
            analyzing.value = false;
        }
    }
}

function autoAnalyze() {
    if (!game.value) return;
    runAnalysis(12, 3, false);
}

function manualAnalyze() {
    actionError.value = '';
    runAnalysis(16, 3, true);
}

let saveQueue = Promise.resolve();

function persistState() {
    if (!game.value) return Promise.resolve();
    const snapshot = {
        fen: latestFen.value,
        moves: moves.value.map((m) => ({ ...m })),
        pgn: buildPgn(initialFen.value, moves.value),
    };
    const gameId = game.value.id;
    saveQueue = saveQueue
        .then(() => api.updateGame(gameId, snapshot))
        .then((updated) => {
            if (updated && game.value && game.value.id === gameId) {
                game.value.updated_at = updated.updated_at;
            }
        })
        .catch((e) => {
            actionError.value = `No se pudo guardar la partida: ${e.message}`;
        });
    return saveQueue;
}

function resetBoardOverlays() {
    arrows.value = [];
    highlights.value = [];
    showCandidateArrows.value = false;
    activeFeedbackId.value = null;
    hint.value = null;
    hintLevel.value = 0;
}

function dropDiscardedFeedback(list) {
    const uids = new Set(list.map((m) => m.uid));
    feed.value = feed.value.filter(
        (item) => item.kind !== 'feedback' || (item.moveUid && uids.has(item.moveUid)),
    );
}

function pushMove(payload) {
    const entry = {
        uid: payload.uid || newMoveUid(),
        san: payload.san,
        uci: payload.uci,
        from: payload.from,
        to: payload.to,
        promotion: payload.promotion || null,
        description: payload.description || null,
        color: payload.color,
        fen_after: payload.fen_after,
    };
    moves.value = [...moves.value, entry];
    viewIndex.value = moves.value.length;
    resetBoardOverlays();
    analysis.value = null;
    return moves.value[moves.value.length - 1];
}

async function onBoardMove(payload) {
    if (!game.value || isGameOver.value || engineThinking.value) return;
    actionError.value = '';

    // If viewing an earlier move, moving a piece starts a new branch
    if (isViewingHistory.value) {
        const kept = moves.value.slice(0, viewIndex.value);
        moves.value = kept;
        viewIndex.value = kept.length;
        dropDiscardedFeedback(kept);
    }

    const fenBefore = fen.value;
    const historyBefore = moves.value.map((m) => m.san).slice(-16);
    const moverColor = payload.color;
    const isUserMove =
        game.value.mode !== 'engine' || moverColor === (userColor.value === 'white' ? 'w' : 'b');

    const entry = pushMove(payload);
    await persistState();
    autoAnalyze();

    if (isUserMove && feedbackEnabled.value) {
        evaluateMove(fenBefore, entry, historyBefore);
    }

    if (game.value.mode === 'engine') {
        await maybeEngineMove();
    }
}

async function evaluateMove(fenBefore, moveEntry, historyBefore) {
    const item = {
        kind: 'feedback',
        id: `fb-${moveEntry.uid}`,
        moveUid: moveEntry.uid,
        loading: true,
        error: null,
        result: null,
        san: moveEntry.san,
    };
    feed.value.push(item);
    const proxy = feed.value[feed.value.length - 1];
    scrollFeed();

    try {
        const res = await api.explain({
            fen: fenBefore,
            uci: moveEntry.uci,
            move_history: historyBefore,
        });
        const playedDescription = describeLine(fenBefore, [moveEntry.uci], 1)[0];
        res.plain_played = playedDescription?.plain || null;
        res.plain_best = res.best_move
            ? describeLine(fenBefore, [res.best_move.uci], 1)[0]?.plain || null
            : null;
        proxy.result = res;

        const target = moves.value.find((m) => m.uid === moveEntry.uid);
        if (target) {
            target.evaluation = res;
            persistState();
        }
    } catch (e) {
        proxy.error = e.message;
    } finally {
        proxy.loading = false;
        scrollFeed();
    }
}

async function maybeEngineMove() {
    if (!game.value || game.value.mode !== 'engine') return;
    if (isViewingHistory.value || engineThinking.value || !engineTurn.value) return;

    engineThinking.value = true;
    try {
        await new Promise((resolve) => setTimeout(resolve, 350));
        if (!game.value || isViewingHistory.value || !engineTurn.value) return;

        const mover = status.value.turn;
        const fenNow = fen.value;
        const level = game.value.engine_level ?? 5;
        const res = await api.engineMove({
            fen: fenNow,
            skill: level,
            movetime: level <= 3 ? 350 : 700,
        });
        if (!res || !res.move || !res.fen_after) {
            throw new Error('El motor devolvió una respuesta inválida.');
        }
        if (isViewingHistory.value || fen.value !== fenNow) return;

        const engineDescription = describeLine(fenNow, [res.move.uci], 1)[0]?.plain || null;
        pushMove({ ...res.move, fen_after: res.fen_after, color: mover, description: engineDescription });
        await persistState();
        autoAnalyze();
    } catch (e) {
        actionError.value = `No se pudo mover Stockfish: ${e.message}`;
    } finally {
        engineThinking.value = false;
    }
}

watch(analysis, () => {
    expandedLines.value = [];
    if (showCandidateArrows.value) {
        arrows.value = candidateArrows.value;
    }
});

watch(fen, () => {
    expandedLines.value = [];
});

function toggleCandidateArrows() {
    if (!candidateArrows.value.length) return;
    if (showCandidateArrows.value) {
        showCandidateArrows.value = false;
        arrows.value = [];
        return;
    }
    showCandidateArrows.value = true;
    activeFeedbackId.value = null;
    highlights.value = [];
    arrows.value = candidateArrows.value;
}

function toggleFeedbackArrows(item) {
    if (!item?.result) return;
    if (activeFeedbackId.value === item.id) {
        activeFeedbackId.value = null;
        arrows.value = [];
        return;
    }
    const res = item.result;
    const list = [
        {
            from: res.played.from,
            to: res.played.to,
            color: classArrowColor(res.classification),
            label: 'T',
        },
    ];
    if (res.best_move && res.best_move.uci !== res.played.uci) {
        list.push({
            from: res.best_move.uci.slice(0, 2),
            to: res.best_move.uci.slice(2, 4),
            color: '#22c55e',
            label: '1',
        });
    }
    arrows.value = list;
    highlights.value = [];
    showCandidateArrows.value = false;
    activeFeedbackId.value = item.id;
}

async function requestHint() {
    if (!game.value || isGameOver.value || hintLoading.value) return;
    actionError.value = '';
    const nextLevel = hintLevel.value >= 3 ? 1 : hintLevel.value + 1;
    hintLoading.value = true;
    try {
        const res = await api.hint({
            fen: fen.value,
            level: nextLevel,
            move_history: moves.value.slice(0, viewIndex.value).map((m) => m.san).slice(-16),
        });
        hintLevel.value = res.level;
        const hintDescription = res.move
            ? describeLine(fen.value, [res.move.uci], 1)[0]?.plain || null
            : null;
        hint.value = { ...res, plain: hintDescription };
        highlights.value = res.highlight?.squares || [];
        showCandidateArrows.value = false;
        activeFeedbackId.value = null;
        if (res.move) {
            arrows.value = [
                { from: res.move.from, to: res.move.to, color: '#22c55e', label: '1' },
            ];
        } else {
            arrows.value = [];
        }
    } catch (e) {
        actionError.value = `No se pudo pedir la pista: ${e.message}`;
    } finally {
        hintLoading.value = false;
    }
}

function goToView(index) {
    const clamped = Math.max(0, Math.min(moves.value.length, index));
    if (clamped === viewIndex.value) return;
    viewIndex.value = clamped;
    resetBoardOverlays();
    analysis.value = null;
    autoAnalyze();
    if (clamped === moves.value.length && game.value?.mode === 'engine') {
        maybeEngineMove();
    }
}

function goFirst() {
    goToView(0);
}

function goPrev() {
    goToView(viewIndex.value - 1);
}

function goNext() {
    goToView(viewIndex.value + 1);
}

function goLast() {
    goToView(moves.value.length);
}

async function continueFromHere() {
    if (!game.value || !isViewingHistory.value) return;
    actionError.value = '';
    const kept = moves.value.slice(0, viewIndex.value);
    moves.value = kept;
    viewIndex.value = kept.length;
    dropDiscardedFeedback(kept);
    resetBoardOverlays();
    analysis.value = null;
    await persistState();
    autoAnalyze();
    if (game.value.mode === 'engine') {
        await maybeEngineMove();
    }
}

function fenAfterList(list) {
    return list.length ? list[list.length - 1].fen_after : initialFen.value;
}

async function undoMove() {
    if (!game.value || !moves.value.length || engineThinking.value) return;
    actionError.value = '';

    const newMoves = moves.value.map((m) => ({ ...m }));
    newMoves.pop();

    if (game.value.mode === 'engine') {
        let guard = 0;
        while (
            newMoves.length &&
            positionStatus(fenAfterList(newMoves)).turn !== (userColor.value === 'white' ? 'w' : 'b') &&
            guard < 3
        ) {
            newMoves.pop();
            guard++;
        }
    }

    moves.value = newMoves;
    viewIndex.value = newMoves.length;
    dropDiscardedFeedback(newMoves);
    resetBoardOverlays();
    analysis.value = null;

    await persistState();
    autoAnalyze();
    if (game.value.mode === 'engine') {
        await maybeEngineMove();
    }
}

async function sendChat() {
    const message = chatInput.value.trim();
    if (!message || chatLoading.value || !game.value) return;

    actionError.value = '';
    chatLoading.value = true;
    const tempId = `tmp-${Date.now()}`;
    feed.value.push({ kind: 'chat', id: tempId, role: 'user', content: message, source: null });
    chatInput.value = '';
    scrollFeed();

    try {
        const res = await api.chat(game.value.id, { message, fen: fen.value });
        const index = feed.value.findIndex((item) => item.id === tempId);
        if (index !== -1) {
            feed.value[index].id = res.user_message?.id ?? tempId;
        }
        feed.value.push({
            kind: 'chat',
            id: res.assistant_message?.id ?? `a-${Date.now()}`,
            role: 'assistant',
            content: res.assistant_message?.content ?? '',
            source: res.source || null,
        });
    } catch (e) {
        const index = feed.value.findIndex((item) => item.id === tempId);
        if (index !== -1) feed.value.splice(index, 1);
        chatInput.value = message;
        actionError.value = e.message;
    } finally {
        chatLoading.value = false;
        scrollFeed();
    }
}

function quickAsk(question) {
    chatInput.value = question;
    sendChat();
}

function flipBoard() {
    flipped.value = !flipped.value;
}

async function deleteGame() {
    if (!game.value) return;
    if (!window.confirm(`¿Eliminar "${game.value.title}"? Las jugadas y el chat se borran para siempre.`)) return;
    try {
        await api.deleteGame(game.value.id);
        router.push('/partidas');
    } catch (e) {
        actionError.value = e.message;
    }
}
</script>

<template>
    <div v-if="loading" class="py-20 text-center text-sm text-slate-400">Cargando partida…</div>

    <div v-else-if="loadError" class="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center">
        <p class="text-sm text-red-200">{{ loadError }}</p>
        <RouterLink to="/partidas" class="mt-3 inline-block text-sm font-semibold text-sky-300 hover:text-sky-200">
            ← Volver a partidas
        </RouterLink>
    </div>

    <template v-else-if="game">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
                <RouterLink
                    to="/partidas"
                    class="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                    ← Partidas
                </RouterLink>
                <div class="min-w-0">
                    <h1 class="truncate text-xl font-bold tracking-tight text-white">{{ game.title }}</h1>
                    <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                            class="rounded-full px-2 py-0.5 font-medium ring-1 ring-inset"
                            :class="
                                game.mode === 'engine'
                                    ? 'bg-violet-500/10 text-violet-300 ring-violet-500/25'
                                    : 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25'
                            "
                        >
                            {{
                                game.mode === 'engine'
                                    ? `Contra Stockfish · ${engineLevelShortLabel(game.engine_level)} · vos: ${userColor === 'white' ? 'blancas' : 'negras'}`
                                    : 'Estudio / análisis'
                            }}
                        </span>
                        <span class="rounded-full bg-white/5 px-2 py-0.5 text-slate-300 ring-1 ring-inset ring-white/10">
                            {{ sourceLabels[game.source] || game.source }}
                        </span>
                        <span class="text-slate-500">{{ moves.length }} {{ moves.length === 1 ? 'jugada' : 'jugadas' }}</span>
                    </div>
                </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    class="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
                    @click="flipBoard"
                >
                    Girar tablero
                </button>
                <button
                    type="button"
                    class="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="!moves.length || engineThinking"
                    @click="undoMove"
                >
                    Deshacer
                </button>
                <button
                    type="button"
                    class="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/15"
                    @click="deleteGame"
                >
                    Eliminar
                </button>
            </div>
        </div>

        <div v-if="actionError" class="mb-4 flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <span>{{ actionError }}</span>
            <button type="button" class="text-xs text-red-300/80 hover:text-red-100" @click="actionError = ''">Cerrar</button>
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
            <section class="min-w-0">
                <div class="mx-auto w-full max-w-[680px] lg:mx-0">
                <div class="flex items-stretch gap-2">
                    <EvalBar :eval-white="evalWhite" :turn="evalTurn" :orientation="boardOrientation" />
                    <div class="min-w-0 flex-1">
                        <ChessBoard
                            :fen="fen"
                            :orientation="boardOrientation"
                            :movable="movable"
                            :last-move="lastMove"
                            :arrows="arrows"
                            :highlights="highlights"
                            @move="onBoardMove"
                        />
                    </div>
                </div>

                <div class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/40 px-3 py-2 text-xs">
                    <div class="flex flex-wrap items-center gap-3">
                        <span class="text-slate-400">
                            Turno: <span class="font-semibold text-slate-200">{{ turnLabel }}</span>
                        </span>
                        <span v-if="engineThinking" class="inline-flex items-center gap-1.5 text-violet-300">
                            <span class="h-3 w-3 animate-spin rounded-full border-2 border-violet-400/40 border-t-violet-300"></span>
                            Stockfish está pensando…
                        </span>
                        <span v-else-if="isGameOver" class="font-semibold text-amber-300">{{ banner }}</span>
                        <span v-else-if="game.mode === 'study'" class="text-slate-500">Podés mover ambos bandos</span>
                    </div>
                    <span class="font-mono text-[11px] text-slate-500">{{ status.inCheck && !isGameOver ? 'Jaque' : '' }}</span>
                </div>

                <div
                    v-if="isViewingHistory"
                    class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
                >
                    <span>
                        Estás viendo una posición anterior (después de {{ viewIndex }}
                        {{ viewIndex === 1 ? 'jugada' : 'jugadas' }} de {{ moves.length }}). Podés mover una pieza para
                        empezar una rama nueva.
                    </span>
                    <div class="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            class="rounded-lg bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-100 ring-1 ring-inset ring-amber-400/40 transition hover:bg-amber-500/30"
                            @click="continueFromHere"
                        >
                            Seguir jugando desde acá
                        </button>
                        <button
                            type="button"
                            class="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-medium text-slate-100 transition hover:bg-white/10"
                            @click="goLast"
                        >
                            Volver al final
                        </button>
                    </div>
                </div>

                <div v-if="movePairs.length" class="mt-3 rounded-xl border border-white/10 bg-slate-900/40 p-3">
                    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span class="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Jugadas</span>
                        <div class="flex items-center gap-1">
                            <button
                                type="button"
                                title="Ir al inicio"
                                :disabled="viewIndex === 0"
                                class="h-6 w-6 rounded-md border border-white/10 bg-white/5 text-xs text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goFirst"
                            >
                                «
                            </button>
                            <button
                                type="button"
                                title="Jugada anterior"
                                :disabled="viewIndex === 0"
                                class="h-6 w-6 rounded-md border border-white/10 bg-white/5 text-xs text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goPrev"
                            >
                                ‹
                            </button>
                            <span class="min-w-[4.5rem] text-center text-[11px] tabular-nums text-slate-400">
                                {{ viewIndex }} / {{ moves.length }}
                            </span>
                            <button
                                type="button"
                                title="Jugada siguiente"
                                :disabled="viewIndex >= moves.length"
                                class="h-6 w-6 rounded-md border border-white/10 bg-white/5 text-xs text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goNext"
                            >
                                ›
                            </button>
                            <button
                                type="button"
                                title="Ir al final"
                                :disabled="viewIndex >= moves.length"
                                class="h-6 w-6 rounded-md border border-white/10 bg-white/5 text-xs text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goLast"
                            >
                                »
                            </button>
                        </div>
                    </div>
                    <div class="thin-scroll flex max-h-28 flex-wrap content-start gap-x-3 gap-y-1 overflow-y-auto font-mono text-xs text-slate-300">
                        <span v-for="pair in movePairs" :key="pair.n" class="whitespace-nowrap">
                            <span class="text-slate-500">{{ pair.n }}.</span>
                            <button
                                v-if="pair.w"
                                type="button"
                                class="ml-1 rounded px-1 py-0.5 transition hover:bg-white/10"
                                :class="viewIndex - 1 === pair.w.index ? 'bg-sky-500/25 text-sky-100' : ''"
                                :title="pair.w.move.description || spanishSan(pair.w.move.san)"
                                @click="goToView(pair.w.index + 1)"
                            >
                                {{ spanishSan(pair.w.move.san) }}
                                <span
                                    v-if="pair.w.move.evaluation"
                                    class="ml-0.5 font-bold"
                                    :style="{ color: classArrowColor(pair.w.move.evaluation.classification) }"
                                    :title="pair.w.move.evaluation.label"
                                >{{ classMark(pair.w.move.evaluation.classification) }}</span>
                            </button>
                            <button
                                v-if="pair.b"
                                type="button"
                                class="ml-1 rounded px-1 py-0.5 transition hover:bg-white/10"
                                :class="viewIndex - 1 === pair.b.index ? 'bg-sky-500/25 text-sky-100' : ''"
                                :title="pair.b.move.description || spanishSan(pair.b.move.san)"
                                @click="goToView(pair.b.index + 1)"
                            >
                                {{ spanishSan(pair.b.move.san) }}
                                <span
                                    v-if="pair.b.move.evaluation"
                                    class="ml-0.5 font-bold"
                                    :style="{ color: classArrowColor(pair.b.move.evaluation.classification) }"
                                    :title="pair.b.move.evaluation.label"
                                >{{ classMark(pair.b.move.evaluation.classification) }}</span>
                            </button>
                        </span>
                    </div>
                </div>
                </div>
            </section>

            <aside class="flex min-w-0 flex-col gap-4">
                <div class="rounded-2xl border border-white/10 bg-slate-900/60 p-4 shadow-xl">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-300">Análisis</h2>
                        <span class="text-[11px] text-slate-400">
                            {{ analyzing ? 'Analizando…' : analysis ? `Profundidad ${analysis.depth}` : 'Sin análisis' }}
                        </span>
                    </div>

                    <div class="mt-3 flex items-center gap-3">
                        <div class="text-2xl font-bold tabular-nums" :class="evalTextClass">{{ evalLabel }}</div>
                        <div class="text-[11px] leading-snug text-slate-400">
                            {{ describeEval(evalWhite, evalTurn) || 'Evaluación (blancas)' }}<br />
                            Turno: {{ turnLabel }}
                        </div>
                        <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
                            <button
                                type="button"
                                :disabled="!candidateArrows.length"
                                title="Muestra las mejores jugadas con flechas numeradas y de colores"
                                class="rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40"
                                :class="
                                    showCandidateArrows
                                        ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                                        : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                                "
                                @click="toggleCandidateArrows"
                            >
                                {{ showCandidateArrows ? 'Ocultar flechas' : 'Ver flechas' }}
                            </button>
                            <button
                                type="button"
                                :disabled="analyzing"
                                class="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                                @click="manualAnalyze"
                            >
                                Analizar a fondo
                            </button>
                        </div>
                    </div>

                    <div v-if="candidateLines.length" class="mt-3 space-y-2 rounded-lg bg-slate-950/60 px-3 py-2 text-xs">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                Mejores jugadas ({{ candidateLines.length }})
                            </span>
                            <button
                                type="button"
                                class="text-[10px] text-slate-400 underline decoration-dotted underline-offset-2 transition hover:text-slate-200"
                                @click="showNotation = !showNotation"
                            >
                                {{ showNotation ? 'Ocultar notación' : 'Mostrar notación' }}
                            </button>
                        </div>
                        <div
                            v-for="(line, index) in candidateLines"
                            :key="line.multipv ?? index"
                            class="flex items-start gap-2"
                        >
                            <span
                                class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none text-white"
                                :style="{ backgroundColor: candidateColor(index) }"
                            >
                                {{ index + 1 }}
                            </span>
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-baseline gap-x-1.5">
                                    <span class="font-semibold text-slate-100">
                                        {{ line.described[0]?.plain || spanishSan(line.pv_san?.[0]) }}
                                    </span>
                                    <span v-if="showNotation" class="font-mono text-[10px] text-slate-500">
                                        {{ line.described[0]?.san || spanishSan(line.pv_san?.[0]) }}
                                    </span>
                                </div>
                                <div class="mt-0.5 text-[11px] text-slate-400">
                                    {{ describeEval(line.score_white, analysis?.turn) }}
                                </div>
                                <template v-if="line.described.length > 1">
                                    <button
                                        type="button"
                                        class="mt-1 text-[11px] text-sky-400 transition hover:text-sky-300"
                                        @click="toggleLine(index)"
                                    >
                                        {{ expandedLines.includes(index) ? 'Ocultar continuación' : 'Ver continuación' }}
                                    </button>
                                    <div
                                        v-if="expandedLines.includes(index)"
                                        class="mt-1 space-y-0.5 text-[11px] text-slate-400"
                                    >
                                        <div v-for="(move, j) in line.described.slice(1)" :key="j">
                                            · {{ move.plain }}
                                            <span v-if="showNotation" class="font-mono text-slate-500">{{ move.san }}</span>
                                        </div>
                                    </div>
                                </template>
                            </div>
                            <span class="ml-auto shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[11px] tabular-nums text-slate-300">
                                {{ evalText(line.score_white) }}
                            </span>
                        </div>
                    </div>

                    <div class="mt-3 flex items-center gap-2">
                        <button
                            type="button"
                            :disabled="hintLoading || isGameOver"
                            class="flex-1 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-500/30 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                            @click="requestHint"
                        >
                            {{ hintButtonLabel }}
                        </button>
                        <span v-if="hint" class="text-xs text-slate-400">Pista {{ hint.level }}/3</span>
                    </div>

                    <div v-if="hint" class="mt-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-sm leading-relaxed text-emerald-100">
                        {{ hint.text }}
                        <div v-if="hint.move" class="mt-1 text-xs text-emerald-300/80">
                            Jugada sugerida:
                            <span class="font-semibold">{{ hint.plain || spanishSan(hint.move.san) }}</span>
                            <span class="font-mono">({{ spanishSan(hint.move.san) }})</span>
                            · flecha verde con el número 1 en el tablero
                        </div>
                        <div v-else-if="hint.level === 2" class="mt-1 text-xs text-emerald-300/80">
                            La casilla resaltada en ámbar indica la pieza que conviene mover.
                        </div>
                    </div>

                    <div v-if="banner" class="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-200">
                        {{ banner }}
                    </div>
                </div>

                <div class="flex min-h-[24rem] flex-1 flex-col rounded-2xl border border-white/10 bg-slate-900/60 p-4 shadow-xl">
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-300">Tutor</h2>
                        <label class="flex cursor-pointer select-none items-center gap-2 text-xs text-slate-400">
                            <input
                                type="checkbox"
                                :checked="feedbackEnabled"
                                class="accent-emerald-500"
                                @change="toggleFeedback($event.target.checked)"
                            />
                            Explicar mis jugadas
                        </label>
                    </div>

                    <div ref="feedEl" class="thin-scroll mt-3 flex max-h-[27rem] min-h-[16rem] flex-1 flex-col gap-3 overflow-y-auto pr-1">
                        <div v-if="feed.length === 0" class="text-sm text-slate-400">
                            <p>
                                Preguntale lo que quieras sobre la posición actual. El tutor usa el análisis de Stockfish para
                                responderte.
                            </p>
                            <div class="mt-3 flex flex-wrap gap-2">
                                <button
                                    v-for="q in quickQuestions"
                                    :key="q"
                                    type="button"
                                    class="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200 transition hover:bg-white/10"
                                    @click="quickAsk(q)"
                                >
                                    {{ q }}
                                </button>
                            </div>
                        </div>

                        <template v-for="item in feed" :key="item.id">
                            <div
                                v-if="item.kind === 'chat'"
                                class="flex"
                                :class="item.role === 'user' ? 'justify-end' : 'justify-start'"
                            >
                                <div
                                    class="max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm"
                                    :class="
                                        item.role === 'user'
                                            ? 'rounded-br-sm bg-sky-600/80 text-white'
                                            : 'rounded-bl-sm bg-slate-800 text-slate-100 ring-1 ring-white/5'
                                    "
                                >
                                    {{ item.content }}
                                    <span
                                        v-if="item.role === 'assistant' && item.source === 'engine'"
                                        class="mt-1 block text-[10px] text-slate-500"
                                    >
                                        Respuesta sin IA (motor local)
                                    </span>
                                </div>
                            </div>

                            <div v-else-if="item.kind === 'feedback'" class="rounded-xl border border-white/10 bg-slate-950/50 p-3 text-sm">
                                <div v-if="item.loading" class="flex items-center gap-2 text-slate-400">
                                    <span class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"></span>
                                    Evaluando {{ item.san }}…
                                </div>
                                <div v-else-if="item.error" class="text-xs text-amber-300">
                                    No se pudo evaluar {{ item.san }}: {{ item.error }}
                                </div>
                                <div v-else-if="item.result">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="text-sm font-semibold text-white">{{ spanishSan(item.result.played?.san) }}</span>
                                        <span
                                            class="rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset"
                                            :class="classStyle(item.result.classification)"
                                        >
                                            {{ item.result.label }}
                                        </span>
                                        <span class="ml-auto text-[11px] tabular-nums text-slate-400">
                                            {{ evalText(item.result.eval_before_white) }} → {{ evalText(item.result.eval_after_white) }}
                                        </span>
                                    </div>
                                    <div v-if="item.result.plain_played" class="mt-1 text-[11px] text-slate-400">
                                        {{ item.result.plain_played }}
                                    </div>
                                    <p class="mt-2 leading-relaxed text-slate-200">{{ item.result.explanation }}</p>
                                    <p
                                        v-if="
                                            item.result.best_move &&
                                            item.result.classification !== 'best' &&
                                            item.result.classification !== 'excellent'
                                        "
                                        class="mt-1.5 text-xs text-slate-400"
                                    >
                                        Mejor jugada:
                                        <span class="font-semibold text-slate-200">{{ spanishSan(item.result.best_move.san) }}</span>
                                        <span v-if="item.result.plain_best">— {{ item.result.plain_best }}</span>
                                        <span v-if="item.result.best_line_san?.length">
                                            · línea {{ spanishLine(item.result.best_line_san.slice(0, 5)) }}
                                        </span>
                                    </p>
                                    <div class="mt-2 flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            class="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/10"
                                            @click="toggleFeedbackArrows(item)"
                                        >
                                            {{ activeFeedbackId === item.id ? 'Ocultar flechas' : 'Ver flechas en tablero' }}
                                        </button>
                                        <span
                                            v-if="activeFeedbackId === item.id"
                                            class="inline-flex flex-wrap items-center gap-3 text-[10px] text-slate-400"
                                        >
                                            <span class="inline-flex items-center gap-1">
                                                <span
                                                    class="h-2 w-2 rounded-full"
                                                    :style="{ backgroundColor: classArrowColor(item.result.classification) }"
                                                ></span>
                                                tu jugada (T)
                                            </span>
                                            <span
                                                v-if="
                                                    item.result.best_move &&
                                                    item.result.best_move.uci !== item.result.played.uci
                                                "
                                                class="inline-flex items-center gap-1"
                                            >
                                                <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
                                                mejor jugada (1)
                                            </span>
                                        </span>
                                    </div>
                                    <span v-if="item.result.source === 'engine'" class="mt-1 block text-[10px] text-slate-500">
                                        Explicación del motor local
                                    </span>
                                </div>
                            </div>
                        </template>

                        <div v-if="chatLoading" class="flex justify-start">
                            <div class="rounded-2xl rounded-bl-sm bg-slate-800 px-3 py-2 text-sm text-slate-300 ring-1 ring-white/5">
                                <span class="inline-flex items-center gap-2">
                                    <span class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"></span>
                                    Pensando…
                                </span>
                            </div>
                        </div>
                    </div>

                    <form class="mt-3 flex items-end gap-2" @submit.prevent="sendChat">
                        <textarea
                            v-model="chatInput"
                            rows="2"
                            placeholder="Preguntale al tutor: ¿qué muevo?, ¿por qué?"
                            class="thin-scroll flex-1 resize-none rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none"
                            @keydown.enter.exact.prevent="sendChat"
                        ></textarea>
                        <button
                            type="submit"
                            :disabled="chatLoading || !chatInput.trim()"
                            class="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Enviar
                        </button>
                    </form>
                </div>
            </aside>
        </div>
    </template>
</template>
