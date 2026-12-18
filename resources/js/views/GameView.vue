<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
    ArrowLeft,
    ArrowRight,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Download,
    ExternalLink,
    FileCode,
    FileJson,
    FileText,
    FlipVertical2,
    ImageDown,
    Lightbulb,
    LoaderCircle,
    MessageCircle,
    Pencil,
    ChartNoAxesColumn,
    RefreshCw,
    Send,
    Sparkles,
    Trash2,
    Undo2,
    X,
} from '@lucide/vue';
import { api } from '../api';
import { renderBoardImage } from '../boardImage';
import { takePendingGame } from '../gamePrefetch';
import {
    CANDIDATE_ARROW_COLORS,
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_MARKS,
    CLASSIFICATION_STYLES,
    START_FEN,
    buildPgn,
    describeEval,
    describeLine,
    engineLevelInfo,
    evalWhiteToPawns,
    formatEval,
    localizedSan,
    positionStatus,
} from '../chessUtils';
import ChessBoard from '../components/ChessBoard.vue';
import EvalBar from '../components/EvalBar.vue';
import { formatMetadataDate } from '../metadata';
import { settings } from '../settings';
import { playSound, soundForMove, unlockAudio } from '../sounds';
import PlayerBar from '../components/PlayerBar.vue';
import { getBoardTheme } from '../themes/boards';

const props = defineProps({
    id: { type: String, default: null },
    puzzle: { type: String, default: null },
});

const router = useRouter();
const { t, locale } = useI18n();

const game = ref(null);
const loading = ref(true);
const loadError = ref('');
const mainMoves = ref([]);
const variations = ref([]);
const activeLineId = ref('main');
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
const llmAvailable = ref(true);
const feedbackEnabled = ref(settings.explainMoves === true);
const downloadOpen = ref(false);
const downloadMenuEl = ref(null);
const editingTitle = ref(false);
const titleInput = ref('');
const titleInputEl = ref(null);
const savingTitle = ref(false);
const mobilePanel = ref('analysis');

const analysisPanelVisible = computed(() => !isPuzzle.value || puzzleState.value.status === 'solved');
const puzzleData = ref(null);
const puzzleState = ref({ status: 'playing', nextIndex: 0, wrong: false, busy: false });
const puzzleMoveCount = computed(() => Math.ceil((puzzleData.value?.line?.length || 0) / 2));

const isPuzzle = computed(() => Boolean(props.puzzle));

const quickQuestions = computed(() => [
    t('game.quickQuestion1'),
    t('game.quickQuestion2'),
    t('game.quickQuestion3'),
]);

function sourceLabel(source) {
    if (source === 'manual') return t('games.sourceManual');
    if (source === 'screenshot') return t('games.sourceScreenshot');
    if (source === 'fen') return t('games.sourceFen');
    if (source === 'pgn') return t('games.sourcePgn');
    if (source === 'lichess') return t('games.sourceLichess');
    if (source === 'chesscom') return t('games.sourceChesscom');
    if (source === 'catalog') return t('games.sourceCatalog');
    return source;
}

function levelText(level) {
    const info = engineLevelInfo(level);
    return t('levels.short', { level: info.level, elo: info.eloLabel });
}

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function localizedLine(list) {
    return (list || []).map((san) => formatSan(san)).join(' ');
}

function movesCountText(count) {
    return count === 1 ? t('game.moveCountOne', { count }) : t('game.moveCountMany', { count });
}

function classificationLabel(classification) {
    return t(`classifications.${classification}`);
}

function lineMovesFor(lineId, seen = new Set()) {
    if (lineId === 'main') return mainMoves.value;
    if (seen.has(lineId)) return [];
    const variation = variations.value.find((item) => item.id === lineId);
    if (!variation) return [];
    const nextSeen = new Set(seen);
    nextSeen.add(lineId);
    const parentMoves = lineMovesFor(variation.parentId || 'main', nextSeen);
    const branchAt = Math.max(0, Math.min(Number(variation.parentPly) || 0, parentMoves.length));
    return [...parentMoves.slice(0, branchAt), ...(variation.moves || [])];
}

const moves = computed(() => lineMovesFor(activeLineId.value));

function findMoveByUid(uid) {
    if (!uid) return null;
    const mainMatch = mainMoves.value.find((move) => move.uid === uid);
    if (mainMatch) return mainMatch;
    for (const variation of variations.value) {
        const match = (variation.moves || []).find((move) => move.uid === uid);
        if (match) return match;
    }
    return null;
}

const gameMetadata = computed(() => {
    const raw = game.value?.metadata;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
});
const hasMetadata = computed(() => {
    const m = gameMetadata.value;
    return Boolean(
        m.white ||
            m.black ||
            m.event ||
            m.site ||
            m.round ||
            m.date ||
            m.year ||
            m.result ||
            m.opening ||
            m.eco ||
            m.timeControl ||
            m.timeClass ||
            m.variant ||
            m.termination ||
            m.whiteAccuracy != null ||
            m.blackAccuracy != null ||
            m.url,
    );
});
const metadataPlayers = computed(() => {
    const m = gameMetadata.value;
    if (!m.white && !m.black) return null;
    const label = (name, elo) =>
        `${name || t('common.white')}${elo !== null && elo !== undefined && elo !== '' ? ` (${elo})` : ''}`;
    return `${label(m.white, m.whiteElo)} vs ${label(m.black, m.blackElo)}`;
});
const metadataDate = computed(() => formatMetadataDate(gameMetadata.value, locale.value));
const metadataOpening = computed(() => {
    const m = gameMetadata.value;
    if (!m.opening && !m.eco) return null;
    if (m.opening && m.eco) return `${m.opening} (${m.eco})`;
    return m.opening || m.eco;
});
const metadataTime = computed(() => {
    const m = gameMetadata.value;
    const parts = [];
    if (m.timeControl) parts.push(m.timeControl);
    if (m.timeClass) parts.push(m.timeClass);
    return parts.length ? parts.join(' · ') : null;
});
const metadataAccuracy = computed(() => {
    const m = gameMetadata.value;
    const fmt = (value) => {
        const num = Number(value);
        if (!Number.isFinite(num)) return null;
        return `${num.toFixed(1).replace(/\.0$/, '')}%`;
    };
    const white = fmt(m.whiteAccuracy);
    const black = fmt(m.blackAccuracy);
    if (!white && !black) return null;
    if (white && black) return `${t('common.white')} ${white} · ${t('common.black')} ${black}`;
    return white || black;
});
const metadataSourceUrl = computed(() => {
    const url = gameMetadata.value.url;
    return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
});
const metadataSourceLabel = computed(() => {
    const platform = gameMetadata.value.platform;
    if (platform === 'lichess') return t('game.metadataLichess');
    if (platform === 'chesscom') return t('game.metadataChesscom');
    if (platform === 'catalog') return t('game.metadataCatalog');
    return t('game.metadataSource');
});
const exportFooterLines = computed(() => {
    const meta = gameMetadata.value;
    const first = [meta.event, meta.site, metadataDate.value].filter(Boolean).join(' · ');
    const result = meta.result ? `${t('game.metadataResult')}: ${meta.result}` : '';
    const second = [result, metadataOpening.value, metadataTime.value].filter(Boolean).join(' · ');
    return [first, second].filter(Boolean);
});

const initialFen = computed(() => game.value?.initial_fen || START_FEN);
const userColor = computed(() => game.value?.orientation || 'white');
const boardOrientation = computed(() => {
    const base = game.value?.orientation || 'white';
    if (!flipped.value) return base;
    return base === 'white' ? 'black' : 'white';
});

function buildBoardPlayer(color) {
    const colorLabel = color === 'white' ? t('common.white') : t('common.black');
    const ownSide = color === userColor.value;
    const userName = settings.playerName?.trim() || t('game.defaultUserName');

    if (game.value?.mode === 'engine') {
        if (ownSide) {
            return { color, colorLabel, name: userName, subtitle: t('game.playerYou') };
        }
        const info = engineLevelInfo(game.value.engine_level ?? 5);
        return {
            color,
            colorLabel,
            name: 'Stockfish',
            subtitle: t('levels.short', { level: info.level, elo: info.eloLabel }),
        };
    }

    const meta = gameMetadata.value;
    const metaName = color === 'white' ? meta.white : meta.black;
    const metaElo = color === 'white' ? meta.whiteElo : meta.blackElo;
    if (metaName) {
        const elo =
            metaElo !== null && metaElo !== undefined && metaElo !== '' ? Number(metaElo) : NaN;
        return {
            color,
            colorLabel,
            name: String(metaName),
            subtitle: Number.isFinite(elo) ? t('game.playerElo', { elo }) : '',
        };
    }

    if (ownSide) {
        return { color, colorLabel, name: userName, subtitle: t('game.playerYou') };
    }
    return {
        color,
        colorLabel,
        name: t('game.defaultOpponentName'),
        subtitle: '',
    };
}

// Position currently being viewed (may be an earlier move in the history)
const fen = computed(() => {
    if (viewIndex.value > 0 && moves.value[viewIndex.value - 1]) {
        return moves.value[viewIndex.value - 1].fen_after;
    }
    return initialFen.value;
});
const latestFen = computed(() =>
    mainMoves.value.length ? mainMoves.value[mainMoves.value.length - 1].fen_after : initialFen.value,
);
const lastMove = computed(() => {
    if (viewIndex.value === 0) return null;
    const move = moves.value[viewIndex.value - 1];
    return move ? { from: move.from, to: move.to } : null;
});
const isViewingHistory = computed(() => viewIndex.value < moves.value.length);

const status = computed(() => positionStatus(fen.value));
const isGameOver = computed(() => status.value.gameOver);

function boardPlayer(color) {
    const base = buildBoardPlayer(color);
    const turnColor = status.value.turn === 'w' ? 'white' : 'black';
    let badge = null;

    if (status.value.checkmate) {
        const winner = turnColor === 'white' ? 'black' : 'white';
        if (color === winner) {
            badge = { tone: 'checkmate', text: t('game.checkmateBadge') };
        }
    } else if (status.value.stalemate || status.value.draw) {
        badge = { tone: 'draw', text: t('game.drawBadge') };
    } else if (status.value.inCheck && color !== turnColor) {
        badge = { tone: 'check', text: t('game.checkBadge') };
    } else if (!status.value.gameOver && color === turnColor) {
        const thinking =
            engineThinking.value && game.value?.mode === 'engine' && color !== userColor.value;
        badge = thinking
            ? { tone: 'thinking', text: t('game.thinkingShort') }
            : { tone: 'turn', text: t('game.turnBadge') };
    }

    return { ...base, badge };
}

const topPlayer = computed(() =>
    boardPlayer(boardOrientation.value === 'white' ? 'black' : 'white'),
);
const bottomPlayer = computed(() => boardPlayer(boardOrientation.value));

const movable = computed(() => {
    if (!game.value || engineThinking.value) return 'none';
    if (isPuzzle.value) {
        if (puzzleState.value.status !== 'playing' || puzzleState.value.busy) return 'none';
        return 'both';
    }
    if (isGameOver.value) return 'none';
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
    if (!evalWhite.value) return 'text-[var(--ink-muted)]';
    const pawns = evalWhiteToPawns(evalWhite.value, evalTurn.value);
    if (pawns > 0.35) return 'text-[var(--ok)]';
    if (pawns < -0.35) return 'text-[var(--danger)]';
    return 'text-[var(--ink-soft)]';
});

const candidateLines = computed(() => {
    const currentFen = fen.value;
    return (analysis.value?.lines || []).slice(0, 3).map((line) => ({
        ...line,
        described: describeLine(currentFen, line.pv, 7, t, locale.value),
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

const turnLabel = computed(() =>
    status.value.turn === 'w' ? t('common.white') : t('common.black'),
);

const banner = computed(() => {
    if (!status.value.gameOver) return null;
    if (status.value.checkmate) {
        return status.value.turn === 'w' ? t('game.checkmateBlack') : t('game.checkmateWhite');
    }
    if (status.value.stalemate) return t('game.stalemate');
    return t('game.draw');
});

const hintButtonLabel = computed(() => {
    if (hintLoading.value) return t('game.hintThinking');
    if (hintLevel.value === 0) return t('game.hint');
    if (hintLevel.value === 1) return t('game.hintMore');
    if (hintLevel.value === 2) return t('game.hintSolution');
    return t('game.hintNew');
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

onMounted(() => {
    document.addEventListener('click', onDownloadOutsideClick);
    document.addEventListener('keydown', onDownloadKeydown);
    load();
});

onBeforeUnmount(() => {
    document.removeEventListener('click', onDownloadOutsideClick);
    document.removeEventListener('keydown', onDownloadKeydown);
});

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
    const healthPromise = api.health().catch(() => null);
    const applyHealth = (healthData) => {
        if (healthData && typeof healthData.llm_available === 'boolean') {
            llmAvailable.value = healthData.llm_available;
        }
        if (!llmAvailable.value) feedbackEnabled.value = false;
    };
    if (isPuzzle.value) {
        try {
            const [data, healthData] = await Promise.all([api.dailyPuzzle(), healthPromise]);
            applyHealth(healthData);
            game.value = data.game;
            const loadedMoves = Array.isArray(data.game?.moves) ? data.game.moves : [];
            mainMoves.value = loadedMoves.map((move, index) => ({
                ...move,
                uid: move.uid || `puzzle-${data.puzzle?.id || index}-${move.uci || move.san}`,
            }));
            variations.value = [];
            activeLineId.value = 'main';
            puzzleData.value = data.puzzle;
            puzzleState.value = { status: 'playing', nextIndex: 0, wrong: false, busy: false };
            feedbackEnabled.value = settings.explainMoves === true && llmAvailable.value;
            viewIndex.value = moves.value.length;
            feed.value = [];
            loading.value = false;
            scrollFeed();
        } catch (e) {
            loadError.value = t('game.puzzleError', { message: e.message });
            loading.value = false;
        }
        return;
    }
    try {
        const [data, healthData] = await Promise.all([
            takePendingGame(props.id) || api.getGame(props.id),
            healthPromise,
        ]);
        applyHealth(healthData);
        game.value = data;
        feedbackEnabled.value = settings.explainMoves === true && llmAvailable.value;
        const loadedMoves = Array.isArray(data.moves) ? data.moves : [];
        mainMoves.value = loadedMoves.map((move, index) => ({
            ...move,
            uid: move.uid || `legacy-${data.id}-${index}-${move.uci || move.san}`,
        }));
        variations.value = (Array.isArray(data.variations) ? data.variations : []).map(
            (variation, variationIndex) => {
                const id = variation.id || `legacy-var-${data.id}-${variationIndex}`;
                return {
                    id,
                    parentId: variation.parentId || 'main',
                    parentPly: Number.isInteger(variation.parentPly) ? variation.parentPly : 0,
                    moves: (Array.isArray(variation.moves) ? variation.moves : []).map((move, index) => ({
                        ...move,
                        uid:
                            move.uid ||
                            `legacy-${data.id}-${id}-${index}-${move.uci || move.san}`,
                    })),
                };
            },
        );
        activeLineId.value = 'main';
        viewIndex.value = moves.value.length;

        const feedbackItems = mainMoves.value
            .filter((move) => move.evaluation)
            .map(feedbackItemFromMove);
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
    if (!llmAvailable.value) {
        feedbackEnabled.value = false;
        return;
    }
    feedbackEnabled.value = on;
}

watch(llmAvailable, (available) => {
    if (!available) feedbackEnabled.value = false;
});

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
            actionError.value = t('game.analyzeError', { message: e.message });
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
    if (!game.value || isPuzzle.value || !game.value.id) return Promise.resolve();
    const snapshot = {
        fen: latestFen.value,
        moves: mainMoves.value.map((m) => ({ ...m })),
        variations: variations.value.map((variation) => ({
            ...variation,
            moves: (variation.moves || []).map((m) => ({ ...m })),
        })),
        pgn: buildPgn(initialFen.value, mainMoves.value, gameMetadata.value),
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
            actionError.value = t('game.saveError', { message: e.message });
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

function pruneStaleFeedback() {
    const uids = new Set([
        ...mainMoves.value.map((move) => move.uid),
        ...variations.value.flatMap((variation) => (variation.moves || []).map((move) => move.uid)),
    ]);
    feed.value = feed.value.filter(
        (item) => item.kind !== 'feedback' || (item.moveUid && uids.has(item.moveUid)),
    );
}

function playMoveSound(move) {
    if (!settings.soundEnabled) return;
    unlockAudio();
    let isOwnMove = true;
    if ((game.value?.mode === 'engine' || isPuzzle.value) && move?.color) {
        const ownColor = userColor.value === 'white' ? 'w' : 'b';
        isOwnMove = move.color === ownColor;
    }
    playSound(soundForMove(move?.san, move?.fen_after, isOwnMove));
}

function buildMoveEntry(payload) {
    return {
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
}

function appendEntryToActiveLine(entry) {
    if (activeLineId.value === 'main') {
        mainMoves.value = [...mainMoves.value, entry];
        return;
    }
    const variation = variations.value.find((item) => item.id === activeLineId.value);
    if (!variation) {
        mainMoves.value = [...mainMoves.value, entry];
        activeLineId.value = 'main';
        return;
    }
    variation.moves = [...(variation.moves || []), entry];
}

function createVariationFromCurrentPosition(entry) {
    const variation = {
        id: `var-${newMoveUid()}`,
        parentId: activeLineId.value,
        parentPly: viewIndex.value,
        moves: [entry],
    };
    variations.value = [...variations.value, variation];
    activeLineId.value = variation.id;
}

function placeMove(payload) {
    const entry = buildMoveEntry(payload);
    if (isViewingHistory.value) {
        createVariationFromCurrentPosition(entry);
    } else {
        appendEntryToActiveLine(entry);
    }
    viewIndex.value = moves.value.length;
    resetBoardOverlays();
    analysis.value = null;
    playMoveSound(entry);
    return entry;
}

async function applyPuzzleLineMove(index) {
    const move = puzzleData.value?.line?.[index];
    if (!move) return;
    const entry = buildMoveEntry(move);
    mainMoves.value = [...mainMoves.value, entry];
    viewIndex.value = moves.value.length;
    resetBoardOverlays();
    analysis.value = null;
    playMoveSound(entry);
}

function markPuzzleSolved() {
    puzzleState.value = { ...puzzleState.value, status: 'solved', busy: false, wrong: false };
    resetBoardOverlays();
    autoAnalyze();
}

async function onPuzzleBoardMove(payload) {
    if (!puzzleData.value || puzzleState.value.status !== 'playing' || puzzleState.value.busy) return;
    actionError.value = '';
    const expected = puzzleData.value.line?.[puzzleState.value.nextIndex];
    if (!expected) return;
    if (payload.uci !== expected.uci) {
        puzzleState.value = { ...puzzleState.value, wrong: true };
        if (settings.soundEnabled) playSound('wrong');
        return;
    }

    puzzleState.value = { ...puzzleState.value, wrong: false };
    await applyPuzzleLineMove(puzzleState.value.nextIndex);
    let next = puzzleState.value.nextIndex + 1;
    puzzleState.value = { ...puzzleState.value, nextIndex: next };
    const lineLength = puzzleData.value.line?.length || 0;
    if (next >= lineLength) {
        markPuzzleSolved();
        return;
    }

    puzzleState.value = { ...puzzleState.value, busy: true };
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (!isPuzzle.value || !game.value || puzzleState.value.status !== 'playing') return;
    await applyPuzzleLineMove(next);
    next += 1;
    puzzleState.value = { ...puzzleState.value, nextIndex: next, busy: false };
    if (next >= lineLength) markPuzzleSolved();
}

async function onBoardMove(payload) {
    if (isPuzzle.value) {
        await onPuzzleBoardMove(payload);
        return;
    }
    if (!game.value || isGameOver.value || engineThinking.value) return;
    actionError.value = '';

    const fenBefore = fen.value;
    const historyBefore = moves.value.map((m) => m.san).slice(-16);
    const moverColor = payload.color;
    const isUserMove =
        game.value.mode !== 'engine' || moverColor === (userColor.value === 'white' ? 'w' : 'b');

    const entry = placeMove(payload);
    await persistState();
    autoAnalyze();

    if (isUserMove && feedbackEnabled.value && llmAvailable.value) {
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
        const playedDescription = describeLine(fenBefore, [moveEntry.uci], 1, t, locale.value)[0];
        res.plain_played = playedDescription?.plain || null;
        res.plain_best = res.best_move
            ? describeLine(fenBefore, [res.best_move.uci], 1, t, locale.value)[0]?.plain || null
            : null;
        proxy.result = res;

        const target = findMoveByUid(moveEntry.uid);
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
    if (isPuzzle.value || !game.value || game.value.mode !== 'engine') return;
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
            throw new Error(t('game.engineInvalidResponse'));
        }
        if (isViewingHistory.value || fen.value !== fenNow) return;

        const engineDescription = describeLine(fenNow, [res.move.uci], 1, t, locale.value)[0]?.plain || null;
        const entry = buildMoveEntry({
            ...res.move,
            fen_after: res.fen_after,
            color: mover,
            description: engineDescription,
        });
        appendEntryToActiveLine(entry);
        viewIndex.value = moves.value.length;
        resetBoardOverlays();
        analysis.value = null;
        playMoveSound(entry);
        await persistState();
        autoAnalyze();
    } catch (e) {
        actionError.value = t('game.engineMoveError', { message: e.message });
    } finally {
        engineThinking.value = false;
    }
}

watch(analysis, () => {
    if (showCandidateArrows.value) {
        arrows.value = candidateArrows.value;
    }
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
            ? describeLine(fen.value, [res.move.uci], 1, t, locale.value)[0]?.plain || null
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
        actionError.value = t('game.hintError', { message: e.message });
    } finally {
        hintLoading.value = false;
    }
}

function goToView(index) {
    if (isPuzzle.value && puzzleState.value.status !== 'solved') return;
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

function switchLine(lineId) {
    if (lineId === activeLineId.value) return;
    if (lineId !== 'main' && !variations.value.some((item) => item.id === lineId)) return;
    activeLineId.value = lineId;
    viewIndex.value = moves.value.length;
    resetBoardOverlays();
    analysis.value = null;
    autoAnalyze();
    if (game.value?.mode === 'engine') {
        maybeEngineMove();
    }
}

function popActiveMove() {
    if (activeLineId.value === 'main') {
        if (!mainMoves.value.length) return false;
        mainMoves.value = mainMoves.value.slice(0, -1);
        return true;
    }
    const variation = variations.value.find((item) => item.id === activeLineId.value);
    if (!variation) {
        activeLineId.value = 'main';
        return false;
    }
    if ((variation.moves || []).length <= 1) {
        const toRemove = new Set([variation.id]);
        let changed = true;
        while (changed) {
            changed = false;
            for (const item of variations.value) {
                if (toRemove.has(item.parentId) && !toRemove.has(item.id)) {
                    toRemove.add(item.id);
                    changed = true;
                }
            }
        }
        variations.value = variations.value.filter((item) => !toRemove.has(item.id));
        activeLineId.value = variation.parentId || 'main';
        return true;
    }
    variation.moves = variation.moves.slice(0, -1);
    return true;
}

function fenAfterList(list) {
    return list.length ? list[list.length - 1].fen_after : initialFen.value;
}

async function undoMove() {
    if (!game.value || !moves.value.length || engineThinking.value) return;
    actionError.value = '';

    let guard = 0;
    do {
        if (!popActiveMove()) break;
        guard++;
    } while (
        game.value.mode === 'engine' &&
        moves.value.length &&
        positionStatus(fenAfterList(moves.value)).turn !== (userColor.value === 'white' ? 'w' : 'b') &&
        guard < 3
    );

    viewIndex.value = moves.value.length;
    pruneStaleFeedback();
    resetBoardOverlays();
    analysis.value = null;
    if (undid && settings.soundEnabled) {
        unlockAudio();
        playSound('undo');
    }

    await persistState();
    autoAnalyze();
    if (game.value.mode === 'engine') {
        await maybeEngineMove();
    }
}

async function sendChat() {
    if (!llmAvailable.value) return;
    const message = chatInput.value.trim();
    if (!message || chatLoading.value || !game.value) return;

    actionError.value = '';
    chatLoading.value = true;
    const tempId = `tmp-${Date.now()}`;
    feed.value.push({ kind: 'chat', id: tempId, role: 'user', content: message, source: null });
    chatInput.value = '';
    scrollFeed();

    try {
        const payload = {
            message,
            fen: fen.value,
            move_history: moves.value.slice(0, viewIndex.value).map((m) => m.san).slice(-16),
        };
        const res = isPuzzle.value
            ? await api.chatEphemeral(payload)
            : await api.chat(game.value.id, payload);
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

function onDownloadOutsideClick(event) {
    if (!downloadOpen.value) return;
    if (downloadMenuEl.value && !downloadMenuEl.value.contains(event.target)) {
        downloadOpen.value = false;
    }
}

function onDownloadKeydown(event) {
    if (event.key === 'Escape' && downloadOpen.value) {
        downloadOpen.value = false;
    }
}

function toggleDownloadMenu() {
    downloadOpen.value = !downloadOpen.value;
}

function closeDownloadMenu() {
    downloadOpen.value = false;
}

function downloadFileBase() {
    const title = game.value?.title || (isPuzzle.value ? t('game.puzzleDailyTitle') : 'chess-tutor');
    const slug = String(title)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60);
    return slug || 'chess-tutor';
}

function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function reportDownloadError(error) {
    actionError.value = t('game.downloadError', { message: error?.message || String(error) });
}

async function downloadBoardImage() {
    closeDownloadMenu();
    actionError.value = '';
    try {
        const blob = await renderBoardImage({
            fen: fen.value,
            orientation: boardOrientation.value,
            boardTheme: getBoardTheme(settings.boardTheme),
            pieceSet: settings.pieceSet,
            baseUrl: import.meta.env.BASE_URL || '/',
            lastMove: lastMove.value,
            highlights: highlights.value,
            arrows: arrows.value,
            size: 1024,
            title: game.value?.title || '',
            topPlayer: topPlayer.value,
            bottomPlayer: bottomPlayer.value,
            footerLines: exportFooterLines.value,
        });
        triggerDownload(blob, `${downloadFileBase()}-board.png`);
    } catch (error) {
        reportDownloadError(error);
    }
}

function downloadPgn() {
    closeDownloadMenu();
    actionError.value = '';
    try {
        const pgn = buildPgn(initialFen.value, mainMoves.value, gameMetadata.value);
        if (!pgn) throw new Error(t('game.downloadInvalid'));
        triggerDownload(
            new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' }),
            `${downloadFileBase()}.pgn`,
        );
    } catch (error) {
        reportDownloadError(error);
    }
}

function downloadFen() {
    closeDownloadMenu();
    actionError.value = '';
    triggerDownload(
        new Blob([`${fen.value}\n`], { type: 'text/plain;charset=utf-8' }),
        `${downloadFileBase()}.fen`,
    );
}

function cleanExportMove(move) {
    return {
        uid: move.uid,
        san: move.san,
        uci: move.uci,
        from: move.from,
        to: move.to,
        promotion: move.promotion || null,
        color: move.color,
        description: move.description || null,
        fen_after: move.fen_after || null,
        evaluation: move.evaluation || null,
    };
}

function downloadJson() {
    closeDownloadMenu();
    actionError.value = '';
    try {
        const messages = Array.isArray(game.value?.messages)
            ? game.value.messages.map((message) => ({
                  role: message.role,
                  content: message.content,
              }))
            : [];
        const payload = {
            format: 'chess-tutor-game-v1',
            exported_at: new Date().toISOString(),
            title: game.value?.title || '',
            source: game.value?.source || null,
            mode: game.value?.mode || null,
            orientation: boardOrientation.value,
            initial_fen: initialFen.value,
            current_fen: fen.value,
            active_line: activeLineId.value,
            metadata: gameMetadata.value,
            pgn: buildPgn(initialFen.value, mainMoves.value, gameMetadata.value),
            moves: mainMoves.value.map(cleanExportMove),
            variations: variations.value.map((variation) => ({
                id: variation.id,
                parentId: variation.parentId,
                parentPly: variation.parentPly,
                moves: (variation.moves || []).map(cleanExportMove),
            })),
            messages,
        };
        triggerDownload(
            new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
                type: 'application/json;charset=utf-8',
            }),
            `${downloadFileBase()}.json`,
        );
    } catch (error) {
        reportDownloadError(error);
    }
}

function startTitleEdit() {
    if (isPuzzle.value || !game.value || savingTitle.value) return;
    titleInput.value = game.value.title || '';
    editingTitle.value = true;
    nextTick(() => {
        if (titleInputEl.value) {
            titleInputEl.value.focus();
            titleInputEl.value.select();
        }
    });
}

function cancelTitleEdit() {
    if (savingTitle.value) return;
    editingTitle.value = false;
    titleInput.value = game.value?.title || '';
}

async function saveTitleEdit() {
    if (!editingTitle.value || savingTitle.value) return;
    if (!game.value || isPuzzle.value) {
        editingTitle.value = false;
        return;
    }
    const nextTitle = titleInput.value.trim();
    const currentTitle = game.value.title || '';
    if (!nextTitle || nextTitle === currentTitle) {
        editingTitle.value = false;
        titleInput.value = currentTitle;
        return;
    }
    savingTitle.value = true;
    actionError.value = '';
    try {
        const updated = await api.updateGame(game.value.id, { title: nextTitle });
        game.value.title = typeof updated?.title === 'string' ? updated.title : nextTitle;
        if (updated?.updated_at) game.value.updated_at = updated.updated_at;
        editingTitle.value = false;
    } catch (e) {
        actionError.value = t('game.saveError', { message: e.message });
    } finally {
        savingTitle.value = false;
    }
}

async function deleteGame() {
    if (!game.value) return;
    if (!window.confirm(t('game.deleteConfirm', { title: game.value.title }))) return;
    try {
        await api.deleteGame(game.value.id);
        router.push('/games');
    } catch (e) {
        actionError.value = e.message;
    }
}
</script>

<template>
    <div v-if="loading" class="py-20 text-center text-sm text-[var(--muted)]">
        {{ isPuzzle ? t('game.puzzleLoading') : t('game.loading') }}
    </div>

    <div v-else-if="loadError" class="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-center">
        <p class="text-sm text-[var(--danger)]">{{ loadError }}</p>
        <div class="mt-3 flex flex-wrap items-center justify-center gap-3">
            <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                @click="load"
            >
                <RefreshCw class="h-3.5 w-3.5" aria-hidden="true" />
                {{ t('common.retry') }}
            </button>
            <RouterLink
                to="/games"
                class="inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent)] hover:text-[var(--accent)]"
            >
                <ArrowLeft class="h-4 w-4" aria-hidden="true" />
                {{ t('common.backToGames') }}
            </RouterLink>
        </div>
    </div>

    <template v-else-if="game">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div class="flex min-w-0 flex-1 items-center gap-3">
                <div class="min-w-0 flex-1">
                    <template v-if="editingTitle">
                        <div class="flex min-w-0 items-center gap-1.5">
                            <input
                                ref="titleInputEl"
                                v-model="titleInput"
                                type="text"
                                maxlength="120"
                                :aria-label="t('game.editTitle')"
                                class="min-w-0 flex-1 rounded-lg border border-sky-500/60 bg-[var(--surface-inset)] px-2.5 py-1 text-lg font-bold tracking-tight text-[var(--ink-strong)] focus:outline-none"
                                @keydown.enter.prevent="saveTitleEdit"
                                @keydown.esc.prevent="cancelTitleEdit"
                                @blur="saveTitleEdit"
                            />
                            <button
                                type="button"
                                class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ok)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                                :disabled="savingTitle"
                                :title="t('common.save')"
                                :aria-label="t('common.save')"
                                @mousedown.prevent
                                @click="saveTitleEdit"
                            >
                                <LoaderCircle v-if="savingTitle" class="h-4 w-4 animate-spin" aria-hidden="true" />
                                <Check v-else class="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                                :disabled="savingTitle"
                                :title="t('common.cancel')"
                                :aria-label="t('common.cancel')"
                                @mousedown.prevent
                                @click="cancelTitleEdit"
                            >
                                <X class="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                    </template>
                    <template v-else>
                        <div class="flex min-w-0 items-center gap-2">
                            <h1 class="truncate text-xl font-bold tracking-tight text-[var(--ink-strong)]">{{ game.title }}</h1>
                            <button
                                v-if="!isPuzzle"
                                type="button"
                                class="inline-flex shrink-0 items-center justify-center rounded-md p-1 text-[var(--muted-2)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                                :title="t('game.editTitle')"
                                :aria-label="t('game.editTitle')"
                                @click="startTitleEdit"
                            >
                                <Pencil class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        </div>
                    </template>
                    <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                            v-if="isPuzzle"
                            class="rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-[var(--warn)] ring-1 ring-inset ring-amber-500/25"
                        >
                            {{ t('game.puzzleDailyTitle') }}
                        </span>
                        <span
                            v-else
                            class="rounded-full px-2 py-0.5 font-medium ring-1 ring-inset"
                            :class="
                                game.mode === 'engine'
                                    ? 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25'
                                    : 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25'
                            "
                        >
                            {{
                                game.mode === 'engine'
                                    ? t('game.modeEngine', {
                                          level: levelText(game.engine_level),
                                          color: userColor === 'white' ? t('common.whiteLower') : t('common.blackLower'),
                                      })
                                    : t('game.modeStudy')
                            }}
                        </span>
                        <span
                            v-if="!isPuzzle"
                            class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]"
                        >
                            {{ sourceLabel(game.source) }}
                        </span>
                        <span class="text-[var(--muted-2)]">
                            {{ isPuzzle ? movesCountText(puzzleMoveCount) : movesCountText(moves.length) }}
                        </span>
                    </div>
                </div>
            </div>

            <div class="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
                <div ref="downloadMenuEl" class="relative">
                    <button
                        type="button"
                        class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)] sm:px-3"
                        aria-haspopup="menu"
                        :aria-expanded="downloadOpen"
                        :aria-label="t('game.downloadOptions')"
                        :title="t('game.downloadOptions')"
                        @click="toggleDownloadMenu"
                    >
                        <Download class="h-3.5 w-3.5" aria-hidden="true" />
                        <span class="hidden sm:inline">{{ t('game.download') }}</span>
                        <ChevronDown
                            class="h-3.5 w-3.5 transition-transform"
                            :class="downloadOpen ? 'rotate-180' : ''"
                            aria-hidden="true"
                        />
                    </button>
                    <div
                        v-if="downloadOpen"
                        class="absolute left-0 z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1 shadow-2xl sm:left-auto sm:right-0"
                        role="menu"
                        :aria-label="t('game.downloadOptions')"
                    >
                        <button
                            type="button"
                            role="menuitem"
                            class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[var(--surface-soft)]"
                            @click="downloadBoardImage"
                        >
                            <ImageDown class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                            <span class="min-w-0">
                                <span class="block text-xs font-semibold text-[var(--ink-strong)]">
                                    {{ t('game.downloadImage') }}
                                </span>
                                <span class="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                                    {{ t('game.downloadImageHint') }}
                                </span>
                            </span>
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[var(--surface-soft)]"
                            @click="downloadPgn"
                        >
                            <FileText class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                            <span class="min-w-0">
                                <span class="block text-xs font-semibold text-[var(--ink-strong)]">
                                    {{ t('game.downloadPgn') }}
                                </span>
                                <span class="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                                    {{ t('game.downloadPgnHint') }}
                                </span>
                            </span>
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[var(--surface-soft)]"
                            @click="downloadFen"
                        >
                            <FileCode class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                            <span class="min-w-0">
                                <span class="block text-xs font-semibold text-[var(--ink-strong)]">
                                    {{ t('game.downloadFen') }}
                                </span>
                                <span class="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                                    {{ t('game.downloadFenHint') }}
                                </span>
                            </span>
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-[var(--surface-soft)]"
                            @click="downloadJson"
                        >
                            <FileJson class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                            <span class="min-w-0">
                                <span class="block text-xs font-semibold text-[var(--ink-strong)]">
                                    {{ t('game.downloadJson') }}
                                </span>
                                <span class="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                                    {{ t('game.downloadJsonHint') }}
                                </span>
                            </span>
                        </button>
                    </div>
                </div>
                <button
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)] sm:px-3"
                    :aria-label="t('game.flipBoard')"
                    :title="t('game.flipBoard')"
                    @click="flipBoard"
                >
                    <FlipVertical2 class="h-3.5 w-3.5" aria-hidden="true" />
                    <span class="hidden sm:inline">{{ t('game.flipBoard') }}</span>
                </button>
                <button
                    v-if="!isPuzzle"
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3"
                    :disabled="!moves.length || engineThinking"
                    :aria-label="t('game.undo')"
                    :title="t('game.undo')"
                    @click="undoMove"
                >
                    <Undo2 class="h-3.5 w-3.5" aria-hidden="true" />
                    <span class="hidden sm:inline">{{ t('game.undo') }}</span>
                </button>
                <button
                    v-if="!isPuzzle"
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/5 px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] transition hover:bg-red-500/15 sm:px-3"
                    :aria-label="t('game.delete')"
                    :title="t('game.delete')"
                    @click="deleteGame"
                >
                    <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                    <span class="hidden sm:inline">{{ t('game.delete') }}</span>
                </button>
            </div>
        </div>

        <div
            v-if="!isPuzzle && hasMetadata"
            class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs"
        >
            <span v-if="metadataPlayers" class="font-semibold text-[var(--ink-strong)]">{{ metadataPlayers }}</span>
            <span
                v-if="gameMetadata.result"
                class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 font-semibold text-[var(--ink)] ring-1 ring-inset ring-[var(--line)]"
            >
                {{ gameMetadata.result }}
            </span>
            <span v-if="metadataDate" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataDate') }}:</span> {{ metadataDate }}
            </span>
            <span v-if="gameMetadata.event" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataEvent') }}:</span> {{ gameMetadata.event }}
            </span>
            <span v-if="gameMetadata.round" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataRound') }}:</span> {{ gameMetadata.round }}
            </span>
            <span v-if="gameMetadata.site" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataSite') }}:</span> {{ gameMetadata.site }}
            </span>
            <span v-if="metadataOpening" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataOpening') }}:</span> {{ metadataOpening }}
            </span>
            <span v-if="metadataTime" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataTimeControl') }}:</span> {{ metadataTime }}
            </span>
            <span v-if="gameMetadata.variant" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataVariant') }}:</span> {{ gameMetadata.variant }}
            </span>
            <span v-if="gameMetadata.termination" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataTermination') }}:</span> {{ gameMetadata.termination }}
            </span>
            <span v-if="metadataAccuracy" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataAccuracy') }}:</span> {{ metadataAccuracy }}
            </span>
            <a
                v-if="metadataSourceUrl"
                :href="metadataSourceUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
            >
                {{ metadataSourceLabel }}
                <ExternalLink class="h-3 w-3" aria-hidden="true" />
            </a>
        </div>

        <div v-if="actionError" class="mb-4 flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-[var(--danger)]">
            <span>{{ actionError }}</span>
            <button type="button" class="text-xs text-[var(--danger)] hover:text-[var(--danger)]" @click="actionError = ''">{{ t('game.closeError') }}</button>
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
            <section class="min-w-0">
                <div class="mx-auto w-full max-w-[680px] lg:mx-0">
                <div class="mb-2">
                    <PlayerBar :player="topPlayer" />
                </div>
                <div class="flex items-stretch gap-2">
                    <EvalBar
                        v-if="!isPuzzle || puzzleState.status === 'solved'"
                        :eval-white="evalWhite"
                        :turn="evalTurn"
                        :orientation="boardOrientation"
                    />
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
                <div class="mt-2">
                    <PlayerBar :player="bottomPlayer" />
                </div>

                <div
                    v-if="isPuzzle && puzzleData"
                    class="mt-3 rounded-xl border px-3 py-2.5 text-xs"
                    :class="
                        puzzleState.status === 'solved'
                            ? 'border-emerald-500/30 bg-emerald-500/10'
                            : puzzleState.wrong
                              ? 'border-red-500/30 bg-red-500/10'
                              : 'border-[var(--line)] bg-[var(--surface)]'
                    "
                >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="font-semibold text-[var(--ink-strong)]">{{ t('game.puzzleDailyTitle') }}</span>
                            <span
                                v-if="puzzleData.rating"
                                class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]"
                            >
                                {{ t('game.puzzleRating', { rating: puzzleData.rating }) }}
                            </span>
                            <span
                                v-for="theme in puzzleData.themes || []"
                                :key="theme"
                                class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] text-[var(--muted)]"
                            >
                                {{ theme }}
                            </span>
                        </div>
                        <a
                            v-if="puzzleData.url"
                            :href="puzzleData.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                        >
                            {{ t('game.puzzleViewOnLichess') }}
                            <ExternalLink class="h-3 w-3" aria-hidden="true" />
                        </a>
                    </div>
                    <p v-if="puzzleState.status === 'solved'" class="mt-2 font-semibold text-[var(--ok)]">
                        {{ t('game.puzzleSolvedTitle') }}
                        {{
                            t('game.puzzleSolvedBody', {
                                count: Math.ceil((puzzleData.line?.length || 0) / 2),
                            })
                        }}
                    </p>
                    <p v-else-if="puzzleState.wrong" class="mt-2 font-semibold text-[var(--danger)]">
                        {{ t('game.puzzleWrong') }}
                    </p>
                    <p v-else-if="!puzzleState.busy" class="mt-2 text-[var(--muted)]">
                        {{
                            puzzleData.player_color === 'black'
                                ? t('game.puzzlePlayBlack')
                                : t('game.puzzlePlayWhite')
                        }}
                    </p>
                    <p v-else class="mt-2 text-[var(--muted)]">{{ t('game.puzzleOpponentReply') }}</p>
                </div>

                <div
                    v-if="isViewingHistory && !isPuzzle"
                    class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-[var(--warn)]"
                >
                    <span>
                        {{ t('game.historyBanner', { index: viewIndex, total: moves.length }) }}
                    </span>
                    <div class="flex flex-wrap items-center gap-2">
                        <button
                            v-if="activeLineId !== 'main'"
                            type="button"
                            class="rounded-lg bg-amber-500/20 px-2.5 py-1 font-semibold text-[var(--warn)] ring-1 ring-inset ring-amber-400/40 transition hover:bg-amber-500/30"
                            @click="switchLine('main')"
                        >
                            {{ t('game.backToMainLine') }}
                        </button>
                        <button
                            type="button"
                            class="rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1 font-medium text-[var(--ink-soft)] transition hover:bg-[var(--surface-hover)]"
                            @click="goLast"
                        >
                            {{ t('game.backToEnd') }}
                        </button>
                    </div>
                </div>

                <div v-if="movePairs.length" class="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span class="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">{{ t('game.moves') }}</span>
                        <div class="flex items-center gap-1">
                            <button
                                type="button"
                                :title="t('game.goStart')"
                                :aria-label="t('game.goStart')"
                                :disabled="(isPuzzle && puzzleState.status !== 'solved') || viewIndex === 0"
                                class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goFirst"
                            >
                                <ChevronsLeft class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                :title="t('game.prevMove')"
                                :aria-label="t('game.prevMove')"
                                :disabled="(isPuzzle && puzzleState.status !== 'solved') || viewIndex === 0"
                                class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goPrev"
                            >
                                <ChevronLeft class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span class="min-w-[4.5rem] text-center text-[11px] tabular-nums text-[var(--muted)]">
                                {{ viewIndex }} / {{ moves.length }}
                            </span>
                            <button
                                type="button"
                                :title="t('game.nextMove')"
                                :aria-label="t('game.nextMove')"
                                :disabled="(isPuzzle && puzzleState.status !== 'solved') || viewIndex >= moves.length"
                                class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goNext"
                            >
                                <ChevronRight class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                :title="t('game.goEnd')"
                                :aria-label="t('game.goEnd')"
                                :disabled="(isPuzzle && puzzleState.status !== 'solved') || viewIndex >= moves.length"
                                class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                                @click="goLast"
                            >
                                <ChevronsRight class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                    <div class="thin-scroll flex max-h-28 flex-wrap content-start gap-x-3 gap-y-1 overflow-y-auto font-mono text-xs text-[var(--ink-muted)]">
                        <span v-for="pair in movePairs" :key="pair.n" class="whitespace-nowrap">
                            <span class="text-[var(--muted-2)]">{{ pair.n }}.</span>
                            <button
                                v-if="pair.w"
                                type="button"
                                :disabled="isPuzzle && puzzleState.status !== 'solved'"
                                class="ml-1 rounded px-1 py-0.5 transition hover:bg-[var(--surface-hover)]"
                                :class="viewIndex - 1 === pair.w.index ? 'bg-sky-500/25 text-[var(--accent)]' : ''"
                                :title="pair.w.move.description || formatSan(pair.w.move.san)"
                                @click="goToView(pair.w.index + 1)"
                            >
                                {{ formatSan(pair.w.move.san) }}
                                <span
                                    v-if="pair.w.move.evaluation"
                                    class="ml-0.5 font-bold"
                                    :style="{ color: classArrowColor(pair.w.move.evaluation.classification) }"
                                    :title="classificationLabel(pair.w.move.evaluation.classification)"
                                >{{ classMark(pair.w.move.evaluation.classification) }}</span>
                            </button>
                            <button
                                v-if="pair.b"
                                type="button"
                                :disabled="isPuzzle && puzzleState.status !== 'solved'"
                                class="ml-1 rounded px-1 py-0.5 transition hover:bg-[var(--surface-hover)]"
                                :class="viewIndex - 1 === pair.b.index ? 'bg-sky-500/25 text-[var(--accent)]' : ''"
                                :title="pair.b.move.description || formatSan(pair.b.move.san)"
                                @click="goToView(pair.b.index + 1)"
                            >
                                {{ formatSan(pair.b.move.san) }}
                                <span
                                    v-if="pair.b.move.evaluation"
                                    class="ml-0.5 font-bold"
                                    :style="{ color: classArrowColor(pair.b.move.evaluation.classification) }"
                                    :title="classificationLabel(pair.b.move.evaluation.classification)"
                                >{{ classMark(pair.b.move.evaluation.classification) }}</span>
                            </button>
                        </span>
                    </div>
                </div>

                <div
                    v-if="variations.length || activeLineId !== 'main'"
                    class="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3"
                >
                    <div class="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                        {{ t('game.variations') }}
                    </div>
                    <div class="flex flex-wrap gap-2 text-xs">
                        <button
                            type="button"
                            class="rounded-lg border px-2.5 py-1 font-medium transition"
                            :class="
                                activeLineId === 'main'
                                    ? 'border-sky-500/60 bg-sky-500/10 text-[var(--accent)]'
                                    : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)]'
                            "
                            @click="switchLine('main')"
                        >
                            {{ t('game.mainLine') }}
                        </button>
                        <button
                            v-for="(variation, index) in variations"
                            :key="variation.id"
                            type="button"
                            class="rounded-lg border px-2.5 py-1 font-medium transition"
                            :class="
                                activeLineId === variation.id
                                    ? 'border-sky-500/60 bg-sky-500/10 text-[var(--accent)]'
                                    : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)]'
                            "
                            @click="switchLine(variation.id)"
                        >
                            {{ t('game.variationName', { n: index + 1 }) }}:
                            {{ formatSan(variation.moves?.[0]?.san) }}
                            <span class="opacity-70">
                                ({{ t('game.variationFrom', { ply: variation.parentPly }) }})
                            </span>
                        </button>
                    </div>
                </div>
                </div>
            </section>

            <aside class="flex min-w-0 flex-col gap-4">
                <div
                    v-if="analysisPanelVisible"
                    class="grid grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-1 lg:hidden"
                >
                    <button
                        type="button"
                        class="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                        :class="
                            mobilePanel === 'analysis'
                                ? 'bg-[var(--surface)] text-[var(--ink-strong)] ring-1 ring-inset ring-[var(--line)]'
                                : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                        "
                        :aria-pressed="mobilePanel === 'analysis'"
                        @click="mobilePanel = 'analysis'"
                    >
                        <ChartNoAxesColumn class="h-3.5 w-3.5" aria-hidden="true" />
                        {{ t('game.analysisTitle') }}
                    </button>
                    <button
                        type="button"
                        class="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                        :class="
                            mobilePanel === 'tutor'
                                ? 'bg-[var(--surface)] text-[var(--ink-strong)] ring-1 ring-inset ring-[var(--line)]'
                                : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                        "
                        :aria-pressed="mobilePanel === 'tutor'"
                        @click="mobilePanel = 'tutor'"
                    >
                        <MessageCircle class="h-3.5 w-3.5" aria-hidden="true" />
                        {{ t('game.tutorTitle') }}
                    </button>
                </div>

                <div
                    v-if="analysisPanelVisible"
                    class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl"
                    :class="mobilePanel === 'analysis' ? 'block' : 'hidden lg:block'"
                >
                    <div class="flex items-center justify-between gap-2">
                        <h2 class="text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{{ t('game.analysisTitle') }}</h2>
                        <span class="text-[11px] text-[var(--muted)]">
                            {{ analyzing ? t('game.analyzing') : analysis ? t('game.depth', { depth: analysis.depth }) : t('game.noAnalysis') }}
                        </span>
                    </div>

                    <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <div class="text-2xl font-bold tabular-nums" :class="evalTextClass">{{ evalLabel }}</div>
                        <div class="text-[11px] leading-snug text-[var(--muted)]">
                            {{ describeEval(evalWhite, evalTurn, t) || t('game.evalFallback') }}<br />
                            {{ t('game.turn') }} {{ turnLabel }}
                        </div>
                        <div class="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                            <button
                                type="button"
                                :disabled="!candidateArrows.length"
                                :title="t('game.showArrows')"
                                class="rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40"
                                :class="
                                    showCandidateArrows
                                        ? 'border-sky-500/50 bg-sky-500/15 text-[var(--accent)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                                "
                                @click="toggleCandidateArrows"
                            >
                                {{ showCandidateArrows ? t('game.hideArrows') : t('game.showArrows') }}
                            </button>
                            <button
                                type="button"
                                :disabled="analyzing"
                                class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                                @click="manualAnalyze"
                            >
                                <Sparkles class="h-3.5 w-3.5" aria-hidden="true" />
                                {{ t('game.analyzeDeeply') }}
                            </button>
                        </div>
                    </div>

                    <div v-if="candidateLines.length" class="mt-3 space-y-2 rounded-lg bg-[var(--surface-inset)] px-3 py-2 text-xs">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-2)]">
                                {{ t('game.bestMoves', { count: candidateLines.length }) }}
                            </span>
                            <button
                                type="button"
                                class="text-[10px] text-[var(--muted)] underline decoration-dotted underline-offset-2 transition hover:text-[var(--ink)]"
                                @click="showNotation = !showNotation"
                            >
                                {{ showNotation ? t('game.hideNotation') : t('game.showNotation') }}
                            </button>
                        </div>
                        <div
                            v-for="(line, index) in candidateLines"
                            :key="line.multipv ?? index"
                            class="flex items-start gap-2"
                        >
                            <span
                                class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none text-[var(--ink-strong)]"
                                :style="{ backgroundColor: candidateColor(index) }"
                            >
                                {{ index + 1 }}
                            </span>
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-baseline gap-x-1.5">
                                    <span class="font-semibold text-[var(--ink-soft)]">
                                        {{ line.described[0]?.plain || formatSan(line.pv_san?.[0]) }}
                                    </span>
                                    <span v-if="showNotation" class="font-mono text-[10px] text-[var(--muted-2)]">
                                        {{ line.described[0]?.san || formatSan(line.pv_san?.[0]) }}
                                    </span>
                                </div>
                                <div class="mt-0.5 text-[11px] text-[var(--muted)]">
                                    {{ describeEval(line.score_white, analysis?.turn, t) }}
                                </div>
                                <template v-if="line.described.length > 1">
                                    <button
                                        type="button"
                                        class="mt-1 text-[11px] text-[var(--accent)] transition hover:text-[var(--accent)]"
                                        @click="toggleLine(index)"
                                    >
                                        {{ expandedLines.includes(index) ? t('game.hideContinuation') : t('game.showContinuation') }}
                                    </button>
                                    <div
                                        v-if="expandedLines.includes(index)"
                                        class="mt-1 space-y-0.5 text-[11px] text-[var(--muted)]"
                                    >
                                        <div v-for="(move, j) in line.described.slice(1)" :key="j">
                                            · {{ move.plain }}
                                            <span v-if="showNotation" class="font-mono text-[var(--muted-2)]">{{ move.san }}</span>
                                        </div>
                                    </div>
                                </template>
                            </div>
                            <span class="ml-auto shrink-0 rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--ink-muted)]">
                                {{ evalText(line.score_white) }}
                            </span>
                        </div>
                    </div>

                    <div class="mt-3 flex items-center gap-2">
                        <button
                            type="button"
                            :disabled="hintLoading || isGameOver"
                            class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-[var(--ok)] ring-1 ring-inset ring-emerald-500/30 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                            @click="requestHint"
                        >
                            <Lightbulb class="h-4 w-4" aria-hidden="true" />
                            {{ hintButtonLabel }}
                        </button>
                        <span v-if="hint" class="text-xs text-[var(--muted)]">{{ t('game.hintLevel', { level: hint.level }) }}</span>
                    </div>

                    <div v-if="hint" class="mt-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-sm leading-relaxed text-[var(--ok)]">
                        {{ hint.text }}
                        <div v-if="hint.move" class="mt-1 text-xs text-[var(--ok)]">
                            {{ t('game.suggestedMove') }}
                            <span class="font-semibold">{{ hint.plain || formatSan(hint.move.san) }}</span>
                            <span class="font-mono">({{ formatSan(hint.move.san) }})</span>
                            · {{ t('game.arrowHint') }}
                        </div>
                        <div v-else-if="hint.level === 2" class="mt-1 text-xs text-[var(--ok)]">
                            {{ t('game.amberHint') }}
                        </div>
                    </div>

                    <div v-if="banner" class="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-[var(--warn)]">
                        {{ banner }}
                    </div>
                </div>

                <div
                    class="min-h-0 flex-1 flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl lg:min-h-[24rem]"
                    :class="mobilePanel === 'tutor' || !analysisPanelVisible ? 'flex' : 'hidden lg:flex'"
                >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h2 class="text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{{ t('game.tutorTitle') }}</h2>
                        <label
                            class="flex items-center gap-2 text-xs text-[var(--muted)]"
                            :class="llmAvailable ? 'cursor-pointer select-none' : 'cursor-not-allowed opacity-60'"
                            :title="llmAvailable ? undefined : t('game.tutorNotConfiguredTitle')"
                        >
                            <input
                                type="checkbox"
                                :checked="llmAvailable && feedbackEnabled"
                                :disabled="!llmAvailable"
                                class="accent-emerald-500 disabled:cursor-not-allowed"
                                @change="toggleFeedback($event.target.checked)"
                            />
                            {{ t('game.explainMoves') }}
                        </label>
                    </div>

                    <div
                        v-if="!llmAvailable"
                        class="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-sm text-[var(--warn)]"
                    >
                        <p class="font-semibold">{{ t('game.tutorNotConfiguredTitle') }}</p>
                        <p class="mt-1 text-xs leading-relaxed">{{ t('game.tutorNotConfiguredBody') }}</p>
                    </div>

                    <template v-else>
                    <div ref="feedEl" class="thin-scroll mt-3 flex max-h-[22rem] min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1 lg:max-h-[27rem] lg:min-h-[16rem]">
                        <div v-if="feed.length === 0" class="text-sm text-[var(--muted)]">
                            <p>{{ t('game.emptyChat') }}</p>
                            <div class="mt-3 flex flex-wrap gap-2">
                                <button
                                    v-for="q in quickQuestions"
                                    :key="q"
                                    type="button"
                                    class="rounded-full border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1 text-xs text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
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
                                            : 'rounded-bl-sm bg-[var(--surface-2)] text-[var(--ink-soft)] ring-1 ring-[var(--line-soft)]'
                                    "
                                >
                                    {{ item.content }}
                                    <span
                                        v-if="item.role === 'assistant' && item.source === 'engine'"
                                        class="mt-1 block text-[10px] text-[var(--muted-2)]"
                                    >
                                        {{ t('game.localEngineReply') }}
                                    </span>
                                </div>
                            </div>

                            <div v-else-if="item.kind === 'feedback'" class="rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-3 text-sm">
                                <div v-if="item.loading" class="flex items-center gap-2 text-[var(--muted)]">
                                    <span class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"></span>
                                    {{ t('game.evaluating', { san: item.san }) }}
                                </div>
                                <div v-else-if="item.error" class="text-xs text-[var(--warn)]">
                                    {{ t('game.evalFailed', { san: item.san, error: item.error }) }}
                                </div>
                                <div v-else-if="item.result">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <span class="text-sm font-semibold text-[var(--ink-strong)]">{{ formatSan(item.result.played?.san) }}</span>
                                        <span
                                            class="rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset"
                                            :class="classStyle(item.result.classification)"
                                        >
                                            {{ classificationLabel(item.result.classification) }}
                                        </span>
                                        <span class="ml-auto inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--muted)]">
                                            {{ evalText(item.result.eval_before_white) }}
                                            <ArrowRight class="h-3 w-3" aria-hidden="true" />
                                            {{ evalText(item.result.eval_after_white) }}
                                        </span>
                                    </div>
                                    <div v-if="item.result.plain_played" class="mt-1 text-[11px] text-[var(--muted)]">
                                        {{ item.result.plain_played }}
                                    </div>
                                    <p class="mt-2 leading-relaxed text-[var(--ink)]">{{ item.result.explanation }}</p>
                                    <p
                                        v-if="
                                            item.result.best_move &&
                                            item.result.classification !== 'best' &&
                                            item.result.classification !== 'excellent'
                                        "
                                        class="mt-1.5 text-xs text-[var(--muted)]"
                                    >
                                        {{ t('game.bestMove') }}
                                        <span class="font-semibold text-[var(--ink)]">{{ formatSan(item.result.best_move.san) }}</span>
                                        <span v-if="item.result.plain_best">— {{ item.result.plain_best }}</span>
                                        <span v-if="item.result.best_line_san?.length">
                                            · {{ t('game.line', { line: localizedLine(item.result.best_line_san.slice(0, 5)) }) }}
                                        </span>
                                    </p>
                                    <div class="mt-2 flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            class="rounded-md border border-[var(--line)] bg-[var(--surface-soft)] px-2 py-1 text-[11px] font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                                            @click="toggleFeedbackArrows(item)"
                                        >
                                            {{ activeFeedbackId === item.id ? t('game.hideFeedbackArrows') : t('game.showFeedbackArrows') }}
                                        </button>
                                        <span
                                            v-if="activeFeedbackId === item.id"
                                            class="inline-flex flex-wrap items-center gap-3 text-[10px] text-[var(--muted)]"
                                        >
                                            <span class="inline-flex items-center gap-1">
                                                <span
                                                    class="h-2 w-2 rounded-full"
                                                    :style="{ backgroundColor: classArrowColor(item.result.classification) }"
                                                ></span>
                                                {{ t('game.legendYourMove') }}
                                            </span>
                                            <span
                                                v-if="
                                                    item.result.best_move &&
                                                    item.result.best_move.uci !== item.result.played.uci
                                                "
                                                class="inline-flex items-center gap-1"
                                            >
                                                <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
                                                {{ t('game.legendBestMove') }}
                                            </span>
                                        </span>
                                    </div>
                                    <span v-if="item.result.source === 'engine'" class="mt-1 block text-[10px] text-[var(--muted-2)]">
                                        {{ t('game.localEngineExplanation') }}
                                    </span>
                                </div>
                            </div>
                        </template>

                        <div v-if="chatLoading" class="flex justify-start">
                            <div class="rounded-2xl rounded-bl-sm bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--ink-muted)] ring-1 ring-[var(--line-soft)]">
                                <span class="inline-flex items-center gap-2">
                                    <span class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"></span>
                                    {{ t('game.thinkingChat') }}
                                </span>
                            </div>
                        </div>
                    </div>

                    <form class="mt-3 flex items-end gap-2" @submit.prevent="sendChat">
                        <textarea
                            v-model="chatInput"
                            rows="2"
                            :placeholder="t('game.chatPlaceholder')"
                            class="thin-scroll flex-1 resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                            @keydown.enter.exact.prevent="sendChat"
                        ></textarea>
                        <button
                            type="submit"
                            :disabled="chatLoading || !chatInput.trim()"
                            class="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                            :aria-label="t('game.send')"
                            :title="t('game.send')"
                        >
                            <Send class="h-4 w-4" aria-hidden="true" />
                            <span class="hidden sm:inline">{{ t('game.send') }}</span>
                        </button>
                    </form>
                    </template>
                </div>
            </aside>
        </div>
    </template>
</template>
