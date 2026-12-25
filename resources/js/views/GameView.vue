<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
    ArrowLeft,
    BookOpen,
    ChartColumn,
    Check,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    ExternalLink,
    FileCode,
    FileJson,
    FileText,
    Flag,
    FlipVertical2,
    Handshake,
    ImageDown,
    Info,
    Lightbulb,
    List,
    LoaderCircle,
    MessageCircle,
    MoreHorizontal,
    Pencil,
    RefreshCw,
    Settings as SettingsIcon,
    Trash2,
    Trophy,
    Undo2,
    X,
} from '@lucide/vue';
import { api } from '../api';
import { renderBoardImage } from '../boardImage';
import { takePendingGame } from '../gamePrefetch';
import {
    CANDIDATE_ARROW_COLORS,
    CLASSIFICATION_ARROW_COLORS,
    START_FEN,
    buildPgn,
    describeLine,
    engineLevelInfo,
    evalWhiteToPawns,
    formatEval,
    hasThreefoldRepetition,
    positionStatus,
    repetitionKey,
} from '../chessUtils';
import AnalysisTab from '../components/AnalysisTab.vue';
import BrandIcon from '../components/BrandIcon.vue';
import ChessBoard from '../components/ChessBoard.vue';
import CoachPanel from '../components/CoachPanel.vue';
import EvalBar from '../components/EvalBar.vue';
import GameAnalysisPanel from '../components/GameAnalysisPanel.vue';
import GameEndModal from '../components/GameEndModal.vue';
import GameInfoModal from '../components/GameInfoModal.vue';
import MovesPanel from '../components/MovesPanel.vue';
import PlayerBar from '../components/PlayerBar.vue';
import PuzzlePanel from '../components/PuzzlePanel.vue';
import ReviewComment from '../components/ReviewComment.vue';
import ReviewActionBar from '../components/ReviewActionBar.vue';
import ReviewStrip from '../components/ReviewStrip.vue';
import VariationsPanel from '../components/VariationsPanel.vue';
import { formatMetadataDate } from '../metadata';
import { reviewMoveArrows } from '../reviewArrows';
import { buildReviewMoveContext } from '../reviewChat';
import { REVIEW_PLAYBACK_SPEEDS, isReviewKeyMove, reviewPlaybackStep } from '../reviewPlayback';
import { settings } from '../settings';
import { playSound, soundForMove, unlockAudio } from '../sounds';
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
const activeFeedbackId = ref(null);
const analysis = ref(null);
const analysisCache = new Map();
const quickEval = ref(null);
const quickEvalCache = new Map();
let quickEvalSeq = 0;
let quickEvalInFlight = null;
const analyzing = ref(false);
const reviewAnalysis = ref(null);
const reviewPlaying = ref(false);
const reviewKeyPly = ref(null);
const reviewSpeed = ref(REVIEW_PLAYBACK_SPEEDS.fast);
const reviewBestArrow = ref(false);
let reviewTimer = null;
const hint = ref(null);
const hintLevel = ref(0);
const hintLoading = ref(false);
const skipHint = ref(false);
const feed = ref([]);
const engineFeed = ref([]);
const activeTab = ref('moves');
const gameAnalysisPanelRef = ref(null);
const coachPanel = ref(null);
const chatInput = ref('');
const chatLoading = ref(false);
const engineThinking = ref(false);
const engineMoveRetry = ref(false);
const actionError = ref('');
const llmAvailable = ref(true);
const feedbackEnabled = ref(settings.explainMoves === true);
const gameMenuOpen = ref(false);
const gameMenuEl = ref(null);
const gameMenuButtonEl = ref(null);
const gameMenuDropdownEl = ref(null);
const gameMenuStyle = ref({});
const editingTitle = ref(false);
const titleInput = ref('');
const titleInputEl = ref(null);
const savingTitle = ref(false);
const drawOffering = ref(false);
const localNotice = ref('');
const gameInfoOpen = ref(false);
const gameEndModalOpen = ref(false);
const endModalReady = ref(false);
const isCompactViewport = ref(false);
let compactMediaQuery = null;
const gameAnalysisAnalyzing = ref(false);
const reviewMode = computed(() => activeTab.value === 'review');

const analysisPanelVisible = computed(() => !isPuzzle.value || puzzleState.value.status === 'solved');
const puzzleData = ref(null);
const puzzleState = ref({ status: 'playing', nextIndex: 0, wrong: false, busy: false });
const puzzleMoveCount = computed(() => Math.ceil((puzzleData.value?.line?.length || 0) / 2));
const puzzleCompletedMoves = computed(() =>
    Math.min(puzzleMoveCount.value, Math.ceil((puzzleState.value.nextIndex || 0) / 2)),
);
function puzzleStepClass(step) {
    if (step <= puzzleCompletedMoves.value) {
        return 'border-emerald-500/40 bg-emerald-500/15 text-[var(--ok)]';
    }
    if (step === puzzleCompletedMoves.value + 1 && puzzleState.value.wrong) {
        return 'border-red-500/50 bg-red-500/15 text-[var(--danger)]';
    }
    if (step === puzzleCompletedMoves.value + 1) {
        return 'border-amber-500/40 bg-amber-500/10 text-[var(--warn)]';
    }
    return 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted-2)]';
}

const isPuzzle = computed(() => Boolean(props.puzzle));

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

function movesCountText(count) {
    return count === 1 ? t('game.moveCountOne', { count }) : t('game.moveCountMany', { count });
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
const metadataTermination = computed(() => {
    const value = gameMetadata.value.termination;
    if (!value) return null;
    if (value === 'resignation') return t('game.terminationResignation');
    if (value === 'agreement') return t('game.terminationAgreement');
    if (value === 'threefold') return t('game.terminationThreefold');
    return value;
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
const isHistoricalGame = computed(
    () =>
        !isPuzzle.value &&
        Boolean(game.value) &&
        ['lichess', 'chesscom', 'catalog', 'pgn'].includes(game.value.source),
);
const gameInfoRows = computed(() => {
    if (isPuzzle.value) {
        const puzzle = puzzleData.value;
        if (!puzzle) return [];
        const rows = [];
        if (puzzle.rating) {
            rows.push({ label: t('game.puzzleInfoRating'), value: String(puzzle.rating) });
        }
        rows.push({
            label: t('game.puzzleInfoMoves'),
            value: String(puzzleMoveCount.value),
        });
        if (puzzle.plays) {
            rows.push({ label: t('game.puzzleInfoPlays'), value: String(puzzle.plays) });
        }
        if (puzzle.themes?.length) {
            rows.push({
                label: t('game.puzzleInfoThemes'),
                value: puzzle.themes.join(', '),
            });
        }
        return rows;
    }
    const m = gameMetadata.value;
    const rows = [];
    const push = (label, value) => {
        if (value !== null && value !== undefined && value !== '') {
            rows.push({ label, value: String(value) });
        }
    };
    push(t('game.metadataPlayers'), metadataPlayers.value);
    push(t('game.metadataResult'), m.result);
    push(t('game.metadataDate'), metadataDate.value);
    push(t('game.metadataEvent'), m.event);
    push(t('game.metadataRound'), m.round);
    push(t('game.metadataSite'), m.site);
    push(t('game.metadataOpening'), metadataOpening.value);
    push(t('game.metadataTimeControl'), metadataTime.value);
    push(t('game.metadataVariant'), m.variant);
    push(t('game.metadataTermination'), metadataTermination.value);
    push(t('game.metadataAccuracy'), metadataAccuracy.value);
    return rows;
});
const gameInfoTitle = computed(() =>
    isPuzzle.value ? t('game.puzzleDailyTitle') : t('game.infoTitle'),
);
const gameInfoUrl = computed(() =>
    isPuzzle.value ? puzzleData.value?.url || null : metadataSourceUrl.value,
);
const gameInfoUrlLabel = computed(() =>
    isPuzzle.value
        ? t('game.puzzleViewOnLichess')
        : metadataSourceLabel.value || t('game.metadataViewSource'),
);
const exportFooterLines = computed(() => {
    const meta = gameMetadata.value;
    const first = [meta.event, meta.site, metadataDate.value].filter(Boolean).join(' · ');
    const result = meta.result ? `${t('game.metadataResult')}: ${meta.result}` : '';
    const second = [result, metadataOpening.value, metadataTime.value].filter(Boolean).join(' · ');
    return [first, second].filter(Boolean);
});

const initialFen = computed(() => game.value?.initial_fen || START_FEN);
const startMoveNumber = computed(() => {
    const parsed = Number.parseInt((initialFen.value || '').split(' ')[5] || '1', 10);
    return Number.isFinite(parsed) ? Math.max(1, parsed) : 1;
});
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
const gameEndType = computed(() => {
    const value = gameMetadata.value.gameEnd;
    return ['resignation', 'agreement', 'threefold'].includes(value) ? value : null;
});
const localWinner = computed(() => {
    if (gameMetadata.value.result === '1-0') return 'white';
    if (gameMetadata.value.result === '0-1') return 'black';
    return null;
});
function lineFens(list, limit = list.length) {
    return [
        initialFen.value,
        ...list
            .slice(0, limit)
            .map((move) => move.fen_after)
            .filter(Boolean),
    ];
}
function buildPositionStatus(fenValue, historyFens, includeLocalEnd) {
    const base = positionStatus(fenValue);
    const threefold = hasThreefoldRepetition(historyFens);
    const localEnd = includeLocalEnd ? gameEndType.value : null;
    const localDraw = localEnd === 'agreement' || localEnd === 'threefold';
    return {
        ...base,
        draw: base.draw || threefold || localDraw,
        gameOver: base.gameOver || threefold || Boolean(localEnd),
        threefold,
        localEnd,
    };
}
const currentLineFens = computed(() => lineFens(moves.value, viewIndex.value));
const mainLineFens = computed(() => lineFens(mainMoves.value));
const isAtMainLineEnd = computed(
    () => activeLineId.value === 'main' && viewIndex.value === moves.value.length,
);
const status = computed(() =>
    buildPositionStatus(fen.value, currentLineFens.value, isAtMainLineEnd.value),
);
const isGameOver = computed(() => status.value.gameOver);
const mainStatus = computed(() => buildPositionStatus(latestFen.value, mainLineFens.value, true));
const isMainGameOver = computed(() => mainStatus.value.gameOver);
const hasReview = computed(
    () => isMainGameOver.value || Boolean(gameMetadata.value.result),
);
const canReviewGame = computed(
    () =>
        hasReview.value &&
        !isPuzzle.value &&
        Boolean(game.value?.id) &&
        mainMoves.value.length > 0,
);
const canEndGame = computed(() => {
    if (!game.value || isPuzzle.value || isMainGameOver.value) return false;
    if (game.value.mode === 'engine') return true;
    return ['manual', 'fen', 'screenshot'].includes(game.value.source);
});
const lastMove = computed(() => {
    if (viewIndex.value === 0) return null;
    const move = moves.value[viewIndex.value - 1];
    return move ? { from: move.from, to: move.to } : null;
});
const isViewingHistory = computed(() => viewIndex.value < moves.value.length);

function boardPlayer(color) {
    const base = buildBoardPlayer(color);
    const turnColor = status.value.turn === 'w' ? 'white' : 'black';
    let badge = null;

    if (status.value.checkmate) {
        const winner = turnColor === 'white' ? 'black' : 'white';
        if (color === winner) {
            badge = { tone: 'checkmate', text: t('game.checkmateBadge') };
        }
    } else if (status.value.localEnd === 'resignation') {
        if (color === localWinner.value) {
            badge = { tone: 'checkmate', text: t('game.winnerBadge') };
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
    if (reviewPlaying.value || reviewKeyPly.value !== null) return 'none';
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

const evalWhite = computed(() => analysis.value?.eval_white ?? null);
const evalTurn = computed(() => analysis.value?.turn ?? status.value.turn);
const evalBarWhite = computed(
    () => analysis.value?.eval_white ?? quickEval.value?.eval_white ?? null,
);
const evalBarTurn = computed(
    () => analysis.value?.turn ?? quickEval.value?.turn ?? status.value.turn,
);
const evalLabel = computed(() => (evalWhite.value ? formatEval(evalWhite.value, evalTurn.value) : '—'));
function evalTextClassFor(evalValue, turnValue) {
    if (!evalValue) return 'text-[var(--ink-muted)]';
    const pawns = evalWhiteToPawns(evalValue, turnValue);
    if (pawns > 0.35) return 'text-[var(--ok)]';
    if (pawns < -0.35) return 'text-[var(--danger)]';
    return 'text-[var(--ink-soft)]';
}
const evalTextClass = computed(() => evalTextClassFor(evalWhite.value, evalTurn.value));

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
    if (status.value.localEnd === 'resignation') {
        return localWinner.value === 'white'
            ? t('game.resignationBlack')
            : t('game.resignationWhite');
    }
    if (status.value.stalemate) return t('game.stalemate');
    if (status.value.threefold) return t('game.threefold');
    if (status.value.localEnd === 'agreement') return t('game.drawAgreement');
    return t('game.draw');
});

const endWinnerColor = computed(() => {
    if (!status.value.gameOver) return null;
    if (status.value.checkmate) return status.value.turn === 'w' ? 'black' : 'white';
    if (status.value.localEnd === 'resignation') return localWinner.value;
    return null;
});
const isEndDraw = computed(() => !endWinnerColor.value);
const gameEndResult = computed(() => {
    if (endWinnerColor.value === 'white') return '1-0';
    if (endWinnerColor.value === 'black') return '0-1';
    return '1/2-1/2';
});
const endWinnerName = computed(() =>
    endWinnerColor.value ? buildBoardPlayer(endWinnerColor.value).name : '',
);
const gameEndTitle = computed(() => {
    if (isEndDraw.value) return t('game.endTitleDraw');
    if (endWinnerColor.value === userColor.value) return t('game.endTitleYouWon');
    return t('game.endTitleWinner', { name: endWinnerName.value });
});
const gameEndReason = computed(() => {
    if (status.value.checkmate) return t('game.endByCheckmate');
    if (status.value.localEnd === 'resignation') return t('game.endByResignation');
    if (status.value.stalemate) return t('game.endByStalemate');
    if (status.value.threefold || status.value.localEnd === 'threefold') {
        return t('game.endByThreefold');
    }
    if (status.value.localEnd === 'agreement') return t('game.endByAgreement');
    return t('game.endByDraw');
});
const reviewCurrentMove = computed(() => {
    if (!reviewAnalysis.value || viewIndex.value <= 0) return null;
    return reviewAnalysis.value.moves?.[viewIndex.value - 1] || null;
});
const whitePlayerName = computed(() => buildBoardPlayer('white').name);
const blackPlayerName = computed(() => buildBoardPlayer('black').name);
const reviewMovePlayerLabel = computed(() => {
    const move = reviewCurrentMove.value;
    if (!move) return '';
    const side = move.color === 'w' ? 'white' : 'black';
    const player = buildBoardPlayer(side);
    const color = move.color === 'w' ? t('common.whiteLower') : t('common.blackLower');
    return `${player.name} · ${color}`;
});
const gameTabs = computed(() => {
    const tabs = canReviewGame.value
        ? [{ id: 'review', label: t('game.tabReview'), icon: BookOpen }]
        : [{ id: 'moves', label: t('game.tabMoves'), icon: List }];
    tabs.push(
        { id: 'analysis', label: t('game.tabAnalysis'), icon: Lightbulb },
        { id: 'coach', label: t('game.tabCoach'), icon: MessageCircle },
    );
    return tabs;
});
function findFenIndexInLine(targetFen, list) {
    if (!targetFen) return null;
    const fens = [initialFen.value, ...list.map((move) => move?.fen_after).filter(Boolean)];
    const exact = fens.findIndex((fenValue) => fenValue === targetFen);
    if (exact !== -1) return exact;
    const targetKey = repetitionKey(targetFen);
    if (!targetKey) return null;
    const loose = fens.findIndex((fenValue) => repetitionKey(fenValue) === targetKey);
    return loose !== -1 ? loose : null;
}
function locateChatFen(targetFen) {
    if (!targetFen) return null;
    if (activeLineId.value !== 'main') {
        const currentIndex = findFenIndexInLine(targetFen, moves.value);
        if (currentIndex !== null && currentIndex !== undefined) {
            return { lineId: activeLineId.value, index: currentIndex };
        }
    }
    const mainIndex = findFenIndexInLine(targetFen, mainMoves.value);
    if (mainIndex !== null && mainIndex !== undefined) {
        return { lineId: 'main', index: mainIndex };
    }
    return null;
}
function chatMoveIndexForFen(targetFen) {
    const located = locateChatFen(targetFen);
    return located ? located.index : null;
}
function jumpToChatMove(targetFen) {
    const located = locateChatFen(targetFen);
    if (!located) return;
    stopReviewPlayback();
    if (located.lineId !== activeLineId.value) {
        switchLine(located.lineId);
    }
    goToView(located.index);
}
const reviewAnalysisForMoves = computed(() => {
    const analysis = reviewAnalysis.value;
    if (!analysis || activeLineId.value !== 'main') return null;
    if (Number(analysis.move_count) !== mainMoves.value.length) return null;
    return analysis;
});
const reviewHasProgress = computed(() => {
    const total = reviewAnalysis.value?.moves?.length || moves.value.length;
    return viewIndex.value > 0 && viewIndex.value < total;
});
const compactMobileGameHeader = computed(
    () => !isPuzzle.value && !isHistoricalGame.value && !editingTitle.value,
);

const hintButtonLabel = computed(() => {
    if (hintLoading.value) return t('game.hintThinking');
    if (hintLevel.value === 0) return t('game.hint');
    if (hintLevel.value === 1) return t('game.hintMore');
    if (hintLevel.value === 2) return t('game.hintSolution');
    return t('game.hintNew');
});

function handleCompactViewportChange(event) {
    isCompactViewport.value = event.matches;
    closeGameMenu();
}

onMounted(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
        compactMediaQuery = window.matchMedia('(max-width: 1023px)');
        isCompactViewport.value = compactMediaQuery.matches;
        compactMediaQuery.addEventListener('change', handleCompactViewportChange);
    }
    document.addEventListener('click', onGameMenuOutsideClick);
    document.addEventListener('keydown', onGameMenuKeydown);
    window.addEventListener('scroll', onGameMenuViewportChange, true);
    window.addEventListener('resize', onGameMenuViewportChange);
    load();
});

onBeforeUnmount(() => {
    clearReviewTimer();
    closeGameMenu();
    if (compactMediaQuery) {
        compactMediaQuery.removeEventListener('change', handleCompactViewportChange);
        compactMediaQuery = null;
    }
    document.removeEventListener('click', onGameMenuOutsideClick);
    document.removeEventListener('keydown', onGameMenuKeydown);
    window.removeEventListener('scroll', onGameMenuViewportChange, true);
    window.removeEventListener('resize', onGameMenuViewportChange);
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
    stopReviewPlayback();
    reviewAnalysis.value = null;
    analysis.value = null;
    analysisCache.clear();
    quickEval.value = null;
    quickEvalCache.clear();
    quickEvalSeq += 1;
    quickEvalInFlight = null;
    analyzing.value = false;
    activeTab.value = 'moves';
    skipHint.value = false;
    engineFeed.value = [];
    feed.value = [];
    localNotice.value = '';
    engineMoveRetry.value = false;
    gameInfoOpen.value = false;
    endModalReady.value = false;
    gameEndModalOpen.value = false;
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
            engineFeed.value = [];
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
            fen: m.fen || null,
        }));
        engineFeed.value = feedbackItems;
        feed.value = chatItems;
        if (canReviewGame.value) activeTab.value = 'review';
        loading.value = false;
        scrollFeed();
        await nextTick();
        endModalReady.value = true;
        if (canReviewGame.value && isMainGameOver.value) {
            openGameEndModal();
        }
        if (game.value.mode === 'engine') {
            await maybeEngineMove();
        }
        scheduleQuickEval();
    } catch (e) {
        loadError.value = e.message;
        loading.value = false;
    }
}

function scrollFeed() {
    nextTick(() => {
        coachPanel.value?.scrollToBottom();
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

function classArrowColor(classification) {
    return CLASSIFICATION_ARROW_COLORS[classification] || '#f59e0b';
}

let analysisSeq = 0;

async function runAnalysis(depth = 12, multipv = 3, reportError = false, force = false, onResult = null) {
    if (!game.value) return null;
    const targetFen = fen.value;
    if (!force && analysisCache.has(targetFen)) {
        const cached = analysisCache.get(targetFen);
        analysis.value = cached;
        analyzing.value = false;
        if (onResult) onResult(cached);
        return cached;
    }
    const seq = ++analysisSeq;
    analyzing.value = true;
    try {
        const res = await api.analyze({ fen: targetFen, depth, multipv });
        if (seq === analysisSeq) {
            analysisCache.set(targetFen, res);
            if (targetFen === fen.value) analysis.value = res;
            if (onResult) onResult(res);
        }
        return res;
    } catch (e) {
        if (reportError) {
            actionError.value = t('game.analyzeError', { message: e.message });
        }
        if (onResult) onResult(null);
        return null;
    } finally {
        if (seq === analysisSeq) {
            analyzing.value = false;
        }
    }
}

function manualAnalyze() {
    actionError.value = '';
    engineMoveRetry.value = false;
    runAnalysis(12, 3, true, true);
}

async function scheduleQuickEval() {
    if (!game.value) return;
    if (isPuzzle.value && puzzleState.value.status !== 'solved') return;
    if (reviewPlaying.value) return;
    if (game.value.mode === 'engine' && engineTurn.value && !isGameOver.value) return;

    const targetFen = fen.value;
    if (analysis.value?.fen === targetFen) return;
    if (quickEvalCache.has(targetFen)) {
        quickEval.value = quickEvalCache.get(targetFen);
        return;
    }
    if (quickEvalInFlight === targetFen) return;
    quickEvalInFlight = targetFen;
    const seq = ++quickEvalSeq;
    try {
        const res = await api.analyze({ fen: targetFen, depth: 8, multipv: 1 });
        const entry = { eval_white: res.eval_white, turn: res.turn };
        quickEvalCache.set(targetFen, entry);
        if (seq === quickEvalSeq && targetFen === fen.value) {
            quickEval.value = entry;
        }
    } catch {
        // The analysis panel handles explicit analysis errors; quick eval stays quiet.
    } finally {
        if (quickEvalInFlight === targetFen) quickEvalInFlight = null;
    }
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
        metadata: gameMetadata.value,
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
    reviewBestArrow.value = false;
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
    engineFeed.value = engineFeed.value.filter(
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
    scheduleQuickEval();
}

async function onPuzzleBoardMove(payload) {
    if (!puzzleData.value || puzzleState.value.status !== 'playing' || puzzleState.value.busy) return;
    actionError.value = '';
    engineMoveRetry.value = false;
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
    stopReviewPlayback();
    localNotice.value = '';
    if (isPuzzle.value) {
        await onPuzzleBoardMove(payload);
        return;
    }
    if (!game.value || isGameOver.value || engineThinking.value) return;
    actionError.value = '';
    engineMoveRetry.value = false;

    const fenBefore = fen.value;
    const historyBefore = moves.value.map((m) => m.san).slice(-16);
    const moverColor = payload.color;
    const isUserMove =
        game.value.mode !== 'engine' || moverColor === (userColor.value === 'white' ? 'w' : 'b');

    const entry = placeMove(payload);
    await persistState();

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
    engineFeed.value.push(item);
    const proxy = engineFeed.value[engineFeed.value.length - 1];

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
    }
}

async function maybeEngineMove() {
    if (isPuzzle.value || !game.value || game.value.mode !== 'engine') return;
    if (reviewPlaying.value || reviewKeyPly.value !== null) return;
    if (isViewingHistory.value || engineThinking.value || !engineTurn.value) return;

    if (engineMoveRetry.value) {
        actionError.value = '';
        engineMoveRetry.value = false;
    }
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
        if (isViewingHistory.value || fen.value !== fenNow || isGameOver.value) return;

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
    } catch (e) {
        engineMoveRetry.value = true;
        actionError.value = t('game.engineMoveError', { message: e.message });
    } finally {
        engineThinking.value = false;
    }
}

function retryEngineMove() {
    if (engineThinking.value) return;
    actionError.value = '';
    engineMoveRetry.value = false;
    maybeEngineMove();
}

watch(analysis, () => {
    if (showCandidateArrows.value) {
        arrows.value = candidateArrows.value;
    }
});

watch(fen, (nextFen) => {
    analysis.value = analysisCache.get(nextFen) || null;
    scheduleQuickEval();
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
    if (!game.value || hintLoading.value) return;
    actionError.value = '';
    engineMoveRetry.value = false;
    const targetFen = fen.value;
    const nextLevel = hintLevel.value >= 3 ? 1 : hintLevel.value + 1;
    hintLoading.value = true;
    try {
        const res = await api.hint({
            fen: targetFen,
            level: nextLevel,
            move_history: moves.value.slice(0, viewIndex.value).map((m) => m.san).slice(-16),
        });
        if (res.analysis && targetFen === fen.value) {
            analysis.value = res.analysis;
            analysisCache.set(targetFen, res.analysis);
        }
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

function clearReviewTimer() {
    if (reviewTimer !== null) {
        clearTimeout(reviewTimer);
        reviewTimer = null;
    }
}

function stopReviewPlayback({ clearOverlays = true } = {}) {
    clearReviewTimer();
    const wasActive = reviewPlaying.value || reviewKeyPly.value !== null;
    reviewPlaying.value = false;
    reviewKeyPly.value = null;
    if (wasActive && clearOverlays) {
        arrows.value = [];
        highlights.value = [];
        reviewBestArrow.value = false;
    }
}

function showReviewKeyOverlays(move) {
    arrows.value = reviewMoveArrows(move);
    reviewBestArrow.value = arrows.value.length > 0;
    highlights.value = [];
}

function scheduleReviewStep() {
    clearReviewTimer();
    reviewTimer = setTimeout(() => {
        reviewTimer = null;
        advanceReviewPlayback();
    }, reviewSpeed.value);
}

function advanceReviewPlayback() {
    if (!reviewPlaying.value || !reviewAnalysis.value) return;
    const step = reviewPlaybackStep(reviewAnalysis.value, viewIndex.value);
    if (step.finished && step.nextPly <= viewIndex.value) {
        stopReviewPlayback();
        return;
    }
    goToView(step.nextPly, { fromPlayback: true });
    const move = reviewAnalysis.value.moves?.[step.nextPly - 1];
    if (step.key && isReviewKeyMove(move)) {
        reviewPlaying.value = false;
        reviewKeyPly.value = step.nextPly;
        showReviewKeyOverlays(move);
        return;
    }
    if (step.finished) {
        stopReviewPlayback();
        return;
    }
    scheduleReviewStep();
}

function startReviewPlayback({ restart = false } = {}) {
    if (!reviewAnalysis.value) return;
    clearReviewTimer();
    reviewKeyPly.value = null;
    if (restart || activeLineId.value !== 'main') {
        activeLineId.value = 'main';
        resetBoardOverlays();
        viewIndex.value = 0;
    } else if (viewIndex.value >= moves.value.length) {
        resetBoardOverlays();
        viewIndex.value = 0;
    }
    arrows.value = [];
    highlights.value = [];
    reviewBestArrow.value = false;
    reviewPlaying.value = true;
    scheduleReviewStep();
}

function restartReviewPlayback() {
    startReviewPlayback({ restart: true });
}

function pauseReviewPlayback() {
    clearReviewTimer();
    reviewPlaying.value = false;
}

function continueReviewPlayback() {
    if (!reviewAnalysis.value) return;
    reviewKeyPly.value = null;
    arrows.value = [];
    highlights.value = [];
    reviewBestArrow.value = false;
    if (viewIndex.value >= moves.value.length) {
        stopReviewPlayback();
        return;
    }
    reviewPlaying.value = true;
    scheduleReviewStep();
}

function setReviewSpeed(speed) {
    const value = Number(speed);
    if (!Object.values(REVIEW_PLAYBACK_SPEEDS).includes(value)) return;
    reviewSpeed.value = value;
    if (reviewPlaying.value) scheduleReviewStep();
}

function currentReviewEntry() {
    const list = reviewAnalysis.value?.moves || [];
    if (!list.length) return null;
    const index = viewIndex.value > 0 ? viewIndex.value - 1 : 0;
    return list[index] || null;
}

function toggleReviewBestMove() {
    const entry = currentReviewEntry();
    const best = entry?.best_move;
    if (!best?.uci || best.uci.length < 4) return;
    if (reviewBestArrow.value) {
        reviewBestArrow.value = false;
        arrows.value = [];
        return;
    }
    if (reviewPlaying.value) pauseReviewPlayback();
    reviewBestArrow.value = true;
    highlights.value = [];
    arrows.value = reviewMoveArrows(entry);
}

function reviewNextAction() {
    if (!reviewAnalysis.value) return;
    if (reviewPlaying.value) {
        pauseReviewPlayback();
        return;
    }
    if (reviewKeyPly.value !== null) {
        continueReviewPlayback();
        return;
    }
    startReviewPlayback();
}

function onReviewAnalysisChange(value) {
    stopReviewPlayback();
    reviewAnalysis.value = value || null;
}

function ensureReviewAnalysis() {
    nextTick(() => {
        const panel = Array.isArray(gameAnalysisPanelRef.value)
            ? gameAnalysisPanelRef.value[0]
            : gameAnalysisPanelRef.value;
        panel?.ensureAnalysis?.();
    });
}

function setActiveTab(id) {
    if (id === 'review' && !canReviewGame.value) return;
    if (id === 'moves' && canReviewGame.value) return;
    activeTab.value = id;
}

watch(activeTab, (tab, previous) => {
    if (previous === 'review' && tab !== 'review') {
        stopReviewPlayback();
    }
    if (tab === 'review') ensureReviewAnalysis();
    if (tab === 'coach') {
        nextTick(() => coachPanel.value?.scrollToBottom?.());
    }
});

watch(canReviewGame, (available) => {
    if (available) {
        if (activeTab.value === 'moves') activeTab.value = 'review';
        return;
    }
    if (activeTab.value === 'review') {
        stopReviewPlayback();
        activeTab.value = 'moves';
    }
});

function goToView(index, { fromPlayback = false } = {}) {
    if (!fromPlayback) stopReviewPlayback();
    if (isPuzzle.value && puzzleState.value.status !== 'solved') return;
    const clamped = Math.max(0, Math.min(moves.value.length, index));
    if (clamped === viewIndex.value) return;
    viewIndex.value = clamped;
    resetBoardOverlays();
    analysis.value = null;
    if (!fromPlayback && clamped === moves.value.length && game.value?.mode === 'engine') {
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
    stopReviewPlayback();
    activeLineId.value = lineId;
    viewIndex.value = moves.value.length;
    resetBoardOverlays();
    analysis.value = null;
    if (game.value?.mode === 'engine') {
        maybeEngineMove();
    }
}

function selectReviewMove(ply) {
    stopReviewPlayback();
    if (activeLineId.value !== 'main') switchLine('main');
    goToView(ply);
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
    stopReviewPlayback();
    actionError.value = '';
    engineMoveRetry.value = false;
    localNotice.value = '';

    let guard = 0;
    let undid = false;
    do {
        if (!popActiveMove()) break;
        undid = true;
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
    if (game.value.mode === 'engine') {
        await maybeEngineMove();
    }
}

function reviewMoveForChat() {
    return buildReviewMoveContext({
        moves: moves.value,
        viewIndex: viewIndex.value,
        initialFen: initialFen.value,
        reviewAnalysis: reviewAnalysisForMoves.value,
        canReview: canReviewGame.value,
        isViewingHistory: isViewingHistory.value,
        isPuzzle: isPuzzle.value,
    });
}

async function sendChat() {
    if (!llmAvailable.value) return;
    const message = chatInput.value.trim();
    if (!message || chatLoading.value || !game.value) return;

    actionError.value = '';
    engineMoveRetry.value = false;
    chatLoading.value = true;
    const tempId = `tmp-${Date.now()}`;
    const targetFen = fen.value;
    feed.value.push({
        kind: 'chat',
        id: tempId,
        role: 'user',
        content: message,
        source: null,
        fen: targetFen,
    });
    chatInput.value = '';
    scrollFeed();

    try {
        const payload = {
            message,
            fen: targetFen,
            move_history: moves.value.slice(0, viewIndex.value).map((m) => m.san).slice(-16),
        };
        const reviewMove = isPuzzle.value ? null : reviewMoveForChat();
        if (reviewMove) payload.review_move = reviewMove;
        const res = isPuzzle.value
            ? await api.chatEphemeral(payload)
            : await api.chat(game.value.id, payload);
        if (res.analysis && targetFen === fen.value) {
            analysis.value = res.analysis;
            analysisCache.set(targetFen, res.analysis);
        }
        const index = feed.value.findIndex((item) => item.id === tempId);
        if (index !== -1) {
            feed.value[index].id = res.user_message?.id ?? tempId;
            feed.value[index].fen = res.user_message?.fen ?? targetFen;
        }
        feed.value.push({
            kind: 'chat',
            id: res.assistant_message?.id ?? `a-${Date.now()}`,
            role: 'assistant',
            content: res.assistant_message?.content ?? '',
            source: res.source || null,
            fen: res.assistant_message?.fen ?? targetFen,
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

function setGameMenuScrollLock(locked) {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = locked ? 'hidden' : '';
}

function onGameMenuOutsideClick(event) {
    if (!gameMenuOpen.value) return;
    if (
        gameMenuEl.value?.contains(event.target) ||
        gameMenuDropdownEl.value?.contains(event.target)
    ) {
        return;
    }
    closeGameMenu();
}

function onGameMenuViewportChange(event) {
    if (!gameMenuOpen.value) return;
    if (event?.type === 'scroll' && gameMenuDropdownEl.value?.contains(event.target)) {
        return;
    }
    closeGameMenu();
}

function positionGameMenu() {
    if (typeof window === 'undefined') return;
    const rect = gameMenuButtonEl.value?.getBoundingClientRect();
    if (!rect) return;
    const top = Math.min(rect.bottom + 8, Math.max(8, window.innerHeight - 180));
    const right = Math.max(8, window.innerWidth - rect.right);
    gameMenuStyle.value = {
        top: `${top}px`,
        right: `${right}px`,
        maxHeight: `${Math.max(160, window.innerHeight - top - 12)}px`,
    };
}

function onGameMenuKeydown(event) {
    if (event.key !== 'Escape') return;
    if (gameMenuOpen.value) {
        closeGameMenu();
        return;
    }
    if (reviewMode.value) closeReview();
}

function openSettingsModal() {
    window.dispatchEvent(new CustomEvent('chess-tutor-open-settings'));
}

function toggleGameMenu() {
    if (gameMenuOpen.value) {
        closeGameMenu();
        return;
    }
    if (isCompactViewport.value) {
        gameMenuStyle.value = {};
    } else {
        positionGameMenu();
    }
    gameMenuOpen.value = true;
    setGameMenuScrollLock(isCompactViewport.value);
}

function closeGameMenu() {
    gameMenuOpen.value = false;
    setGameMenuScrollLock(false);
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
    closeGameMenu();
    actionError.value = '';
    engineMoveRetry.value = false;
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
    closeGameMenu();
    actionError.value = '';
    engineMoveRetry.value = false;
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
    closeGameMenu();
    actionError.value = '';
    engineMoveRetry.value = false;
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
    closeGameMenu();
    actionError.value = '';
    engineMoveRetry.value = false;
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
    engineMoveRetry.value = false;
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

function openGameEndModal() {
    if (!game.value?.id || isPuzzle.value) return;
    gameEndModalOpen.value = true;
}

function closeGameEndModal() {
    gameEndModalOpen.value = false;
}

function reviewFromEndModal() {
    gameEndModalOpen.value = false;
    if (!canReviewGame.value) return;
    activeTab.value = 'review';
    if (!reviewAnalysis.value) ensureReviewAnalysis();
}

function closeReview() {
    stopReviewPlayback();
    goLast();
}

function stepReview(delta) {
    stopReviewPlayback();
    goToView(viewIndex.value + delta);
}

watch(isMainGameOver, (over, wasOver) => {
    if (!over) {
        gameEndModalOpen.value = false;
        if (reviewMode.value) {
            stopReviewPlayback();
            activeTab.value = 'moves';
        }
        return;
    }
    if (activeTab.value === 'moves') activeTab.value = 'review';
    if (wasOver || !endModalReady.value) return;
    if (isPuzzle.value || !canReviewGame.value) return;
    openGameEndModal();
});

async function applyLocalEnd(gameEnd, result) {
    if (!game.value) return;
    const metadata = {
        ...gameMetadata.value,
        result,
        termination: gameEnd,
        gameEnd,
    };
    game.value.metadata = metadata;
    stopReviewPlayback();
    resetBoardOverlays();
    localNotice.value = '';
    await persistState();
}

async function resignGame() {
    if (!canEndGame.value || drawOffering.value) return;
    if (!window.confirm(t('game.resignConfirm'))) return;
    actionError.value = '';
    engineMoveRetry.value = false;
    const result = userColor.value === 'white' ? '0-1' : '1-0';
    await applyLocalEnd('resignation', result);
}

async function offerDraw() {
    if (!canEndGame.value || drawOffering.value || engineThinking.value) return;
    actionError.value = '';
    engineMoveRetry.value = false;
    localNotice.value = '';
    stopReviewPlayback();
    if (game.value?.mode !== 'engine') {
        await applyLocalEnd('agreement', '1/2-1/2');
        return;
    }
    drawOffering.value = true;
    try {
        const res = await api.analyze({ fen: latestFen.value, depth: 10, multipv: 1 });
        const balance = Math.abs(evalWhiteToPawns(res.eval_white, res.turn));
        if (balance <= 1) {
            await applyLocalEnd('agreement', '1/2-1/2');
        } else {
            localNotice.value = t('game.drawOfferDeclined');
        }
    } catch (e) {
        actionError.value = t('game.drawOfferError', { message: e.message });
    } finally {
        drawOffering.value = false;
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
        <div
            class="game-compact-header flex flex-wrap items-center justify-between gap-2 lg:mb-4 lg:gap-3"
            :class="compactMobileGameHeader ? 'mb-2 lg:mb-4' : 'mb-3 lg:mb-4'"
        >
            <div class="flex min-w-0 flex-1 items-center gap-3">
                <RouterLink
                    v-if="!editingTitle"
                    to="/games"
                    class="app-brand-mark shrink-0 lg:hidden"
                    :aria-label="t('common.backToGames')"
                >
                    <BrandIcon />
                </RouterLink>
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
                            <button
                                v-if="isPuzzle || isHistoricalGame"
                                type="button"
                                class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)]"
                                :title="t('game.infoTitle')"
                                :aria-label="t('game.infoTitle')"
                                :aria-expanded="gameInfoOpen"
                                @click="gameInfoOpen = true"
                            >
                                <Info class="h-4 w-4" aria-hidden="true" />
                            </button>
                            <h1
                                class="truncate font-bold tracking-tight text-[var(--ink-strong)]"
                                :class="compactMobileGameHeader ? 'text-sm lg:text-xl' : 'text-lg sm:text-xl'"
                            >
                                {{ game.title }}
                            </h1>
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
                    <div
                        class="mt-1 flex w-full flex-wrap items-center gap-1.5 text-[11px]"
                        :class="compactMobileGameHeader ? 'hidden lg:flex' : ''"
                    >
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
                        <span v-if="!isPuzzle" class="text-[var(--muted-2)]">
                            {{ movesCountText(moves.length) }}
                        </span>
                        <div
                            v-if="isPuzzle && puzzleData"
                            class="ml-auto flex items-center gap-1"
                            :title="t('game.puzzleProgress', { done: puzzleCompletedMoves, total: puzzleMoveCount })"
                            :aria-label="t('game.puzzleProgress', { done: puzzleCompletedMoves, total: puzzleMoveCount })"
                        >
                            <span
                                v-for="step in puzzleMoveCount"
                                :key="step"
                                class="flex h-5 w-5 items-center justify-center rounded-full border transition"
                                :class="puzzleStepClass(step)"
                            >
                                <Check
                                    v-if="step <= puzzleCompletedMoves"
                                    class="h-3 w-3"
                                    aria-hidden="true"
                                />
                                <span
                                    v-else
                                    class="h-1.5 w-1.5 rounded-full bg-current opacity-70"
                                ></span>
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
                <template v-if="compactMobileGameHeader && !isPuzzle">
                    <button
                        type="button"
                        class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                        :title="t('game.flipBoard')"
                        :aria-label="t('game.flipBoard')"
                        @click="flipBoard"
                    >
                        <FlipVertical2 class="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                        :disabled="!moves.length || engineThinking"
                        :title="t('game.undo')"
                        :aria-label="t('game.undo')"
                        @click="undoMove"
                    >
                        <Undo2 class="h-4 w-4" aria-hidden="true" />
                    </button>
                </template>
                <div ref="gameMenuEl" class="relative flex items-center">
                    <button
                        ref="gameMenuButtonEl"
                        type="button"
                        class="inline-flex items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                        :class="isCompactViewport ? 'h-11 w-11' : 'h-9 w-9'"
                        aria-haspopup="menu"
                        :aria-expanded="gameMenuOpen"
                        :aria-label="t('game.gameMenu')"
                        :title="t('game.gameMenu')"
                        @click="toggleGameMenu"
                    >
                        <MoreHorizontal class="h-4 w-4" aria-hidden="true" />
                    </button>
                    <Teleport to="body">
                        <template v-if="gameMenuOpen">
                            <div
                                v-if="isCompactViewport"
                                class="fixed inset-0 z-[99] bg-black/50 backdrop-blur-[1px]"
                                aria-hidden="true"
                                @click="closeGameMenu"
                            ></div>
                            <div
                                ref="gameMenuDropdownEl"
                                class="thin-scroll fixed z-[100] overflow-y-auto overscroll-contain bg-[var(--surface-2)] shadow-2xl"
                                :class="
                                    isCompactViewport
                                        ? 'inset-x-0 bottom-0 max-h-[min(85dvh,calc(100dvh-0.75rem))] rounded-t-2xl border-t border-[var(--line)] p-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
                                        : 'w-72 max-w-[calc(100vw-1rem)] rounded-xl border border-[var(--line)] p-1'
                                "
                                :style="isCompactViewport ? undefined : gameMenuStyle"
                                role="menu"
                                :aria-label="t('game.gameMenu')"
                            >
                                <div
                                    v-if="isCompactViewport"
                                    class="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--line-strong)]"
                                    aria-hidden="true"
                                ></div>

                                <div class="game-menu-section-label px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-2)]">
                                    {{ t('game.download') }}
                                </div>
                                <button
                                    type="button"
                                    role="menuitem"
                                    class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                                    @click="closeGameMenu(); downloadBoardImage()"
                                >
                                    <ImageDown class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                                    {{ t('game.downloadImage') }}
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                                    @click="closeGameMenu(); downloadPgn()"
                                >
                                    <FileText class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                                    {{ t('game.downloadPgn') }}
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                                    @click="closeGameMenu(); downloadFen()"
                                >
                                    <FileCode class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                                    {{ t('game.downloadFen') }}
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                                    @click="closeGameMenu(); downloadJson()"
                                >
                                    <FileJson class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                                    {{ t('game.downloadJson') }}
                                </button>

                                <div class="my-1 border-t border-[var(--line)]"></div>
                                <div class="game-menu-section-label px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-2)]">
                                    {{ t('game.menuSectionBoard') }}
                                </div>
                                <button
                                    type="button"
                                    role="menuitem"
                                    class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                                    @click="closeGameMenu(); flipBoard()"
                                >
                                    <FlipVertical2 class="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
                                    {{ t('game.flipBoard') }}
                                </button>
                                <button
                                    v-if="!isPuzzle"
                                    type="button"
                                    role="menuitem"
                                    class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)] disabled:cursor-not-allowed disabled:opacity-40"
                                    :disabled="!moves.length || engineThinking"
                                    @click="closeGameMenu(); undoMove()"
                                >
                                    <Undo2 class="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
                                    {{ t('game.undo') }}
                                </button>
                                <button
                                    type="button"
                                    role="menuitem"
                                    class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                                    @click="closeGameMenu(); openSettingsModal()"
                                >
                                    <SettingsIcon class="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
                                    {{ t('game.menuSettings') }}
                                </button>

                                <template v-if="canEndGame">
                                    <div class="my-1 border-t border-[var(--line)]"></div>
                                    <div class="game-menu-section-label px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-2)]">
                                        {{ t('game.menuSectionGame') }}
                                    </div>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)] disabled:cursor-not-allowed disabled:opacity-40"
                                        :disabled="drawOffering || engineThinking"
                                        @click="closeGameMenu(); offerDraw()"
                                    >
                                        <Handshake class="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
                                        {{ drawOffering ? t('game.drawOfferSending') : t('game.drawOffer') }}
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--warn)] transition hover:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                        :disabled="drawOffering"
                                        @click="closeGameMenu(); resignGame()"
                                    >
                                        <Flag class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        {{ t('game.resign') }}
                                    </button>
                                </template>

                                <template v-if="!isPuzzle">
                                    <div class="my-1 border-t border-[var(--line)]"></div>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        class="game-menu-item flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--danger)] transition hover:bg-red-500/10"
                                        @click="closeGameMenu(); deleteGame()"
                                    >
                                        <Trash2 class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        {{ t('game.delete') }}
                                    </button>
                                </template>
                            </div>
                        </template>
                    </Teleport>
                </div>
            </div>        </div>

        <div
            v-if="!isPuzzle && hasMetadata"
            class="mb-4 hidden flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs lg:flex"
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
            <span v-if="metadataTermination" class="text-[var(--ink-muted)]">
                <span class="text-[var(--muted-2)]">{{ t('game.metadataTermination') }}:</span> {{ metadataTermination }}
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

        <PuzzlePanel
            v-if="isPuzzle && puzzleData"
            class="mb-4"
            :puzzle="puzzleData"
            :state="puzzleState"
        />

        <div
            v-if="actionError"
            class="mb-4 flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-[var(--danger)]"
            role="alert"
        >
            <span>{{ actionError }}</span>
            <div class="flex shrink-0 items-center gap-2">
                <button
                    v-if="engineMoveRetry"
                    type="button"
                    class="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-[var(--danger)] transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    :disabled="engineThinking"
                    @click="retryEngineMove"
                >
                    {{ t('common.retry') }}
                </button>
                <button
                    type="button"
                    class="text-xs text-[var(--danger)] hover:text-[var(--danger)]"
                    @click="actionError = ''; engineMoveRetry = false"
                >
                    {{ t('game.closeError') }}
                </button>
            </div>
        </div>

        <div v-if="localNotice" class="mb-4 flex items-start justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-[var(--accent)]">
            <span>{{ localNotice }}</span>
            <button type="button" class="text-xs text-[var(--accent)] hover:text-[var(--accent)]" @click="localNotice = ''">{{ t('game.closeError') }}</button>
        </div>

        <div
            v-if="banner && activeTab !== 'review'"
            class="mb-3 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-[var(--warn)]"
            role="status"
        >
            <Trophy class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{{ banner }}</span>
        </div>

        <div class="game-layout">
            <section class="min-w-0">
                <div
                    class="game-board-shell mx-auto w-full max-w-[680px] lg:mx-0"
                    :class="compactMobileGameHeader ? 'game-board-shell-compact' : ''"
                >
                    <div class="mb-2">
                        <PlayerBar :player="topPlayer" :compact="isCompactViewport" />
                    </div>
                    <div class="flex items-stretch gap-2">
                        <EvalBar
                            v-if="!isPuzzle || puzzleState.status === 'solved'"
                            :eval-white="evalBarWhite"
                            :turn="evalBarTurn"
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
                        <PlayerBar :player="bottomPlayer" :compact="isCompactViewport" />
                    </div>
                </div>
            </section>

            <aside class="game-side-panel min-w-0">
                <div
                    class="game-tabs flex flex-wrap items-center gap-1"
                    role="tablist"
                    :aria-label="t('game.gameMenu')"
                >
                    <button
                        v-for="tab in gameTabs"
                        :key="tab.id"
                        type="button"
                        role="tab"
                        class="flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition"
                        :class="
                            activeTab === tab.id
                                ? 'bg-[var(--surface-inset)] text-[var(--accent)]'
                                : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                        "
                        :aria-label="tab.label"
                        :title="tab.label"
                        :aria-selected="activeTab === tab.id"
                        @click="setActiveTab(tab.id)"
                    >
                        <component :is="tab.icon" class="tab-icon hidden h-4 w-4 shrink-0" aria-hidden="true" />
                        <span class="tab-label">{{ tab.label }}</span>
                    </button>
                </div>

                <div
                    v-if="activeTab === 'moves'"
                    class="thin-scroll mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1"
                >
                    <MovesPanel
                        v-if="moves.length"
                        flat
                        :moves="moves"
                        :review-analysis="reviewAnalysisForMoves"
                        :start-number="startMoveNumber"
                        :view-index="viewIndex"
                        :disabled="isPuzzle && puzzleState.status !== 'solved'"
                        @select="goToView"
                    />
                    <VariationsPanel
                        v-if="variations.length || activeLineId !== 'main'"
                        flat
                        :variations="variations"
                        :active-line-id="activeLineId"
                        @switch-line="switchLine"
                    />
                </div>

                <div
                    v-else-if="activeTab === 'review'"
                    class="thin-scroll mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1"
                >
                    <ReviewComment
                        :move="reviewCurrentMove"
                        :loading="!reviewAnalysis && gameAnalysisAnalyzing"
                        :accuracy="reviewAnalysis?.accuracy?.[userColor] ?? null"
                        :player-label="reviewMovePlayerLabel"
                        @close="closeReview"
                    />
                    <template v-if="reviewAnalysis">
                        <ReviewActionBar
                            :best-active="reviewBestArrow"
                            :playing="reviewPlaying"
                            :key-ply="reviewKeyPly"
                            :has-progress="reviewHasProgress"
                            :can-restart="viewIndex > 0"
                            :show-coach="false"
                            :speed="reviewSpeed"
                            @best="toggleReviewBestMove"
                            @next="reviewNextAction"
                            @restart="restartReviewPlayback"
                            @change-speed="setReviewSpeed"
                        />
                        <ReviewStrip
                            flat
                            :analysis="reviewAnalysis"
                            :current-ply="viewIndex"
                            :key-ply="reviewKeyPly"
                            @select="selectReviewMove"
                            @prev="stepReview(-1)"
                            @next="stepReview(1)"
                        />
                        <div class="flex flex-wrap items-center gap-3 px-1 text-[10px] text-[var(--muted)]">
                            <span class="inline-flex items-center gap-1.5">
                                <span class="inline-block h-0.5 w-3 rounded-full bg-[#ef4444]"></span>
                                {{ t('game.reviewLegendPlayed') }}
                            </span>
                            <span class="inline-flex items-center gap-1.5">
                                <span class="inline-block h-0.5 w-3 rounded-full bg-[#22c55e]"></span>
                                {{ t('game.reviewLegendBest') }}
                            </span>
                        </div>
                    </template>
                    <button
                        type="button"
                        class="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                        @click="openGameEndModal"
                    >
                        <ChartColumn class="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        {{ t('gameAnalysis.openModal') }}
                    </button>
                </div>

                <AnalysisTab
                    v-else-if="activeTab === 'analysis'"
                    class="mt-3"
                    :analysis-panel-visible="analysisPanelVisible"
                    :analysis="analysis"
                    :analyzing="analyzing"
                    :eval-white="evalWhite"
                    :eval-turn="evalTurn"
                    :eval-label="evalLabel"
                    :eval-text-class="evalTextClass"
                    :candidate-lines="candidateLines"
                    :has-candidate-arrows="candidateArrows.length > 0"
                    :show-candidate-arrows="showCandidateArrows"
                    :turn-label="turnLabel"
                    :hint="hint"
                    :hint-loading="hintLoading"
                    :hint-button-label="hintButtonLabel"
                    :is-game-over="isGameOver"
                    :llm-available="llmAvailable"
                    :feedback-enabled="feedbackEnabled"
                    :feedback-feed="engineFeed"
                    :active-feedback-id="activeFeedbackId"
                    :move-index-for-fen="chatMoveIndexForFen"
                    v-model:skip-hint="skipHint"
                    @manual-analyze="manualAnalyze"
                    @request-hint="requestHint"
                    @toggle-arrows="toggleCandidateArrows"
                    @jump-to-fen="jumpToChatMove"
                    @toggle-feedback="toggleFeedback"
                    @toggle-feedback-arrows="toggleFeedbackArrows"
                />

                <CoachPanel
                    v-else-if="activeTab === 'coach'"
                    ref="coachPanel"
                    class="mt-3"
                    :llm-available="llmAvailable"
                    :feed="feed"
                    :chat-input="chatInput"
                    :chat-loading="chatLoading"
                    :move-index-for-fen="chatMoveIndexForFen"
                    @jump-to-fen="jumpToChatMove"
                    @quick-ask="quickAsk"
                    @send="sendChat"
                    @chat-input="chatInput = $event"
                />
            </aside>
        </div>

        <GameInfoModal
            :open="gameInfoOpen"
            :title="gameInfoTitle"
            :rows="gameInfoRows"
            :url="gameInfoUrl"
            :url-label="gameInfoUrlLabel"
            @close="gameInfoOpen = false"
        />

        <GameEndModal
            :open="gameEndModalOpen"
            :title="gameEndTitle"
            :reason="gameEndReason"
            :result="gameEndResult"
            :review-available="canReviewGame"
            @close="closeGameEndModal"
            @review="reviewFromEndModal"
        >
            <GameAnalysisPanel
                v-if="canReviewGame"
                ref="gameAnalysisPanelRef"
                :game-id="game.id"
                :moves-count="mainMoves.length"
                :llm-available="llmAvailable"
                :white-name="whitePlayerName"
                :black-name="blackPlayerName"
                @analysis-change="onReviewAnalysisChange"
                @analyzing-change="gameAnalysisAnalyzing = $event"
            />
        </GameEndModal>
    </template>
</template>
