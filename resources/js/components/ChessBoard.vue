<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Chess } from 'chess.js';
import { useI18n } from 'vue-i18n';
import { describeMove } from '../chessUtils';
import { animatePieceMove } from '../pieceAnimation';
import { settings } from '../settings';
import { getBoardTheme } from '../themes/boards';

const { t } = useI18n();

const props = defineProps({
    fen: { type: String, required: true },
    orientation: { type: String, default: 'white' },
    movable: { type: String, default: 'both' },
    lastMove: { type: Object, default: null },
    arrows: { type: Array, default: () => [] },
    highlights: { type: Array, default: () => [] },
});

const emit = defineEmits(['move']);

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const promotionOrder = ['q', 'r', 'b', 'n'];
const base = import.meta.env.BASE_URL || '/';
const boardTheme = computed(() => getBoardTheme(settings.boardTheme));
const boardEl = ref(null);
const selected = ref(null);
const targets = ref([]);
const pendingPromotion = ref(null);
const promotionCardEl = ref(null);

const chessState = computed(() => {
    try {
        const chess = new Chess(props.fen);
        const pieces = {};
        let checkSquare = null;
        let winnerSquare = null;
        const turn = chess.turn();
        const inCheck = chess.isCheck();
        const checkmate = chess.isCheckmate();
        const draw = !checkmate && chess.isDraw();

        for (const row of chess.board()) {
            for (const cell of row) {
                if (!cell) continue;
                pieces[cell.square] = cell;
                if (cell.type === 'k') {
                    if (inCheck && cell.color === turn) {
                        checkSquare = cell.square;
                    }
                    if (checkmate && cell.color !== turn) {
                        winnerSquare = cell.square;
                    }
                }
            }
        }

        return { pieces, checkSquare, winnerSquare, draw, turn, gameOver: chess.isGameOver() };
    } catch {
        return {
            pieces: {},
            checkSquare: null,
            winnerSquare: null,
            draw: false,
            turn: 'w',
            gameOver: true,
        };
    }
});

const squares = computed(() => {
    const list = [];
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const rank = props.orientation === 'white' ? 8 - r : r + 1;
            const fileIdx = props.orientation === 'white' ? c : 7 - c;
            const square = files[fileIdx] + rank;
            const isLight = (fileIdx + rank) % 2 === 0;

            list.push({
                square,
                isLight,
                piece: chessState.value.pieces[square] || null,
                fileLabel: (props.orientation === 'white' ? r === 7 : r === 0) ? files[fileIdx] : null,
                rankLabel: (props.orientation === 'white' ? c === 0 : c === 7) ? String(rank) : null,
                isSelected: selected.value === square,
                isLast: !!props.lastMove && (props.lastMove.from === square || props.lastMove.to === square),
                isHighlighted: props.highlights.includes(square),
                isCheck: chessState.value.checkSquare === square,
                isWinnerKing: chessState.value.winnerSquare === square,
                isDrawKing:
                    chessState.value.draw && chessState.value.pieces[square]?.type === 'k',
                target: targets.value.find((t) => t.to === square) || null,
            });
        }
    }
    return list;
});

const promotionOptions = computed(() => {
    const pending = pendingPromotion.value;
    if (!pending) return [];
    return promotionOrder
        .filter((code) => pending.options.includes(code))
        .map((code) => ({
            code,
            label: t(`pieces.${code}`),
            src: `${base}pieces/${settings.pieceSet}/${pending.color}${code.toUpperCase()}.svg`,
        }));
});

watch(
    () => [props.fen, props.movable, props.orientation],
    ([nextFen], [prevFen]) => {
        clearSelection();
        if (!prevFen || nextFen === prevFen) return;
        const moves = findMovePairs(prevFen, nextFen);
        if (!moves.length) return;
        nextTick(() => {
            const root = boardEl.value;
            if (!root) return;
            for (const move of moves) {
                const img = root.querySelector(`img[data-square="${move.to}"]`);
                animatePieceMove(root, img, move.from, move.to, props.orientation);
            }
        });
    },
);

function placementMap(fen) {
    const map = new Map();
    try {
        const chess = new Chess(fen);
        for (const row of chess.board()) {
            for (const cell of row) {
                if (cell) map.set(cell.square, `${cell.color}${cell.type}`);
            }
        }
    } catch {
        return null;
    }
    return map;
}

function squareDistance(a, b) {
    const ac = center(a);
    const bc = center(b);
    return (ac.x - bc.x) ** 2 + (ac.y - bc.y) ** 2;
}

function findMovePairs(prevFen, nextFen) {
    const prev = placementMap(prevFen);
    const next = placementMap(nextFen);
    if (!prev || !next) return [];

    const groups = new Map();
    const group = (code) => {
        if (!groups.has(code)) groups.set(code, { from: [], to: [] });
        return groups.get(code);
    };
    for (const [square, code] of prev) {
        if (next.get(square) !== code) group(code).from.push(square);
    }
    for (const [square, code] of next) {
        if (prev.get(square) !== code) group(code).to.push(square);
    }

    const pairs = [];
    const leftoversFrom = [];
    const leftoversTo = [];
    for (const entry of groups.values()) {
        const froms = [...entry.from];
        const tos = [...entry.to];
        while (froms.length && tos.length) {
            let bestFrom = 0;
            let bestTo = 0;
            let bestDistance = Infinity;
            for (let i = 0; i < froms.length; i += 1) {
                for (let j = 0; j < tos.length; j += 1) {
                    const distance = squareDistance(froms[i], tos[j]);
                    if (distance < bestDistance) {
                        bestDistance = distance;
                        bestFrom = i;
                        bestTo = j;
                    }
                }
            }
            pairs.push({ from: froms.splice(bestFrom, 1)[0], to: tos.splice(bestTo, 1)[0] });
        }
        leftoversFrom.push(...froms);
        leftoversTo.push(...tos);
    }

    // Promotion changes the piece code (pawn -> queen/rook/bishop/knight).
    for (const fromSquare of [...leftoversFrom]) {
        const fromCode = prev.get(fromSquare);
        if (!fromCode) continue;
        const color = fromCode[0];
        const targetIdx = leftoversTo.findIndex((square) => next.get(square)?.[0] === color);
        if (targetIdx !== -1) {
            pairs.push({ from: fromSquare, to: leftoversTo[targetIdx] });
            leftoversTo.splice(targetIdx, 1);
        }
    }

    // Skip large position jumps (new game/import/history jumps).
    if (pairs.length > 2) return [];
    return pairs;
}

function clearSelection() {
    selected.value = null;
    targets.value = [];
    pendingPromotion.value = null;
}

function applyMove(from, to, promotionPiece = null) {
    let chess;
    try {
        chess = new Chess(props.fen);
    } catch {
        return;
    }
    const input = { from, to };
    if (promotionPiece) input.promotion = promotionPiece;
    const applied = chess.move(input);
    if (!applied) return;
    emit('move', {
        from: applied.from,
        to: applied.to,
        promotion: applied.promotion || null,
        san: applied.san,
        description: describeMove(applied, t),
        uci: applied.from + applied.to + (applied.promotion || ''),
        fen_after: chess.fen(),
        color: applied.color,
    });
    clearSelection();
}

function choosePromotion(piece) {
    const pending = pendingPromotion.value;
    if (!pending || !pending.options.includes(piece)) return;
    applyMove(pending.from, pending.to, piece);
}

function focusPromotion() {
    nextTick(() => {
        promotionCardEl.value?.querySelector('button')?.focus();
    });
}

function onPromotionKeydown(event) {
    if (event.key === 'Escape' && pendingPromotion.value) {
        event.preventDefault();
        clearSelection();
    }
}

onMounted(() => window.addEventListener('keydown', onPromotionKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onPromotionKeydown));

function onSquareClick(square) {
    if (props.movable === 'none' || chessState.value.gameOver || pendingPromotion.value) return;

    let chess;
    try {
        chess = new Chess(props.fen);
    } catch {
        return;
    }

    const turn = chess.turn();
    const allowedColor = props.movable === 'both' ? 'both' : props.movable === 'white' ? 'w' : props.movable === 'black' ? 'b' : 'none';
    const canMove = allowedColor === 'both' || allowedColor === turn;
    if (!canMove) {
        clearSelection();
        return;
    }

    if (selected.value) {
        const matches = targets.value.filter((t) => t.to === square);
        if (matches.length) {
            const promotionMoves = matches.filter((move) => move.promotion);
            if (promotionMoves.length) {
                pendingPromotion.value = {
                    from: selected.value,
                    to: square,
                    color: turn,
                    options: promotionMoves.map((move) => move.promotion),
                };
                focusPromotion();
                return;
            }
            applyMove(selected.value, square);
            return;
        }
    }

    const piece = chessState.value.pieces[square];
    if (piece && piece.color === turn) {
        if (selected.value === square) {
            clearSelection();
            return;
        }
        selected.value = square;
        targets.value = chess.moves({ square, verbose: true });
    } else {
        clearSelection();
    }
}

function center(square) {
    const fileIdx = files.indexOf(square[0]);
    const rank = parseInt(square[1], 10);
    if (props.orientation === 'white') {
        return { x: fileIdx + 0.5, y: 8 - rank + 0.5 };
    }
    return { x: 7 - fileIdx + 0.5, y: rank - 1 + 0.5 };
}

const arrowShapes = computed(() =>
    props.arrows
        .filter((a) => a && a.from && a.to)
        .map((a, i) => {
            const start = center(a.from);
            const end = center(a.to);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const headLength = 0.42;
            const headWidth = 0.2;
            const startPad = 0.18;
            const tipPad = 0.08;
            const sx = start.x + ux * startPad;
            const sy = start.y + uy * startPad;
            const baseX = end.x - ux * headLength;
            const baseY = end.y - uy * headLength;
            const tipX = end.x - ux * tipPad;
            const tipY = end.y - uy * tipPad;
            const px = -uy;
            const py = ux;

            const labelT = 0.45;
            return {
                key: `${a.from}-${a.to}-${i}`,
                x1: sx,
                y1: sy,
                x2: baseX,
                y2: baseY,
                points: `${tipX},${tipY} ${baseX + px * headWidth},${baseY + py * headWidth} ${baseX - px * headWidth},${baseY - py * headWidth}`,
                color: a.color || '#3b82f6',
                label: a.label ? String(a.label) : null,
                labelX: start.x + dx * labelT,
                labelY: start.y + dy * labelT,
            };
        }),
);
</script>

<template>
    <div
        ref="boardEl"
        class="relative aspect-square w-full select-none overflow-hidden rounded-xl shadow-2xl ring-1 ring-[var(--line)]"
    >
        <div class="grid h-full w-full grid-cols-8 grid-rows-8">
            <button
                v-for="sq in squares"
                :key="sq.square"
                type="button"
                class="relative flex items-center justify-center outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400"
                :style="{ backgroundColor: sq.isLight ? boardTheme.light : boardTheme.dark }"
                :aria-label="sq.square"
                @click="onSquareClick(sq.square)"
            >
                <div v-if="sq.isLast" class="absolute inset-0 bg-yellow-300/45"></div>
                <div v-if="sq.isSelected" class="absolute inset-0 bg-sky-500/45"></div>
                <div
                    v-if="sq.isHighlighted"
                    class="pointer-events-none absolute inset-0 z-10"
                    style="box-shadow: inset 0 0 0 4px rgba(245, 158, 11, 0.95)"
                ></div>
                <div
                    v-if="sq.isCheck"
                    class="absolute inset-0"
                    style="background: radial-gradient(circle, rgba(239, 68, 68, 0.85) 0%, rgba(239, 68, 68, 0.3) 45%, transparent 72%)"
                ></div>
                <div
                    v-if="sq.isWinnerKing"
                    class="absolute inset-0"
                    style="background: radial-gradient(circle, rgba(34, 197, 94, 0.85) 0%, rgba(34, 197, 94, 0.3) 45%, transparent 72%)"
                ></div>
                <div
                    v-if="sq.isDrawKing"
                    class="absolute inset-0"
                    style="background: radial-gradient(circle, rgba(250, 204, 21, 0.85) 0%, rgba(250, 204, 21, 0.3) 45%, transparent 72%)"
                ></div>

                <img
                    v-if="sq.piece"
                    :src="`${base}pieces/${settings.pieceSet}/${sq.piece.color}${sq.piece.type.toUpperCase()}.svg`"
                    :data-square="sq.square"
                    alt=""
                    draggable="false"
                    class="pointer-events-none relative z-10 h-[88%] w-[88%] select-none"
                    :class="
                        sq.piece.color === 'w'
                            ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]'
                            : 'drop-shadow-[0_1px_1px_rgba(255,255,255,0.12)]'
                    "
                />

                <div
                    v-if="sq.target && !sq.target.captured"
                    class="absolute z-20 h-[28%] w-[28%] rounded-full bg-slate-900/25"
                ></div>
                <div
                    v-if="sq.target && sq.target.captured"
                    class="absolute inset-0 z-20"
                    style="box-shadow: inset 0 0 0 6px rgba(15, 23, 42, 0.28)"
                ></div>

                <span
                    v-if="sq.fileLabel"
                    class="absolute bottom-0.5 right-1 z-20 text-[10px] font-semibold leading-none"
                    :class="sq.isLight ? 'text-amber-900/70' : 'text-amber-100/80'"
                >
                    {{ sq.fileLabel }}
                </span>
                <span
                    v-if="sq.rankLabel"
                    class="absolute left-1 top-0.5 z-20 text-[10px] font-semibold leading-none"
                    :class="sq.isLight ? 'text-amber-900/70' : 'text-amber-100/80'"
                >
                    {{ sq.rankLabel }}
                </span>
            </button>
        </div>

        <svg
            v-if="arrowShapes.length"
            class="pointer-events-none absolute inset-0 z-30 h-full w-full"
            viewBox="0 0 8 8"
            preserveAspectRatio="none"
        >
            <g v-for="arrow in arrowShapes" :key="arrow.key" opacity="0.85">
                <line
                    :x1="arrow.x1"
                    :y1="arrow.y1"
                    :x2="arrow.x2"
                    :y2="arrow.y2"
                    :stroke="arrow.color"
                    stroke-width="0.16"
                    stroke-linecap="round"
                />
                <polygon :points="arrow.points" :fill="arrow.color" />
                <template v-if="arrow.label">
                    <circle
                        :cx="arrow.labelX"
                        :cy="arrow.labelY"
                        r="0.21"
                        :fill="arrow.color"
                        stroke="rgba(15, 23, 42, 0.85)"
                        stroke-width="0.035"
                    />
                    <text
                        :x="arrow.labelX"
                        :y="arrow.labelY"
                        text-anchor="middle"
                        dominant-baseline="central"
                        font-size="0.27"
                        font-weight="700"
                        fill="#ffffff"
                        font-family="ui-sans-serif, system-ui, sans-serif"
                    >
                        {{ arrow.label }}
                    </text>
                </template>
            </g>
        </svg>

        <div
            v-if="pendingPromotion"
            class="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            :aria-label="t('game.promotionTitle')"
            @click.self="clearSelection"
        >
            <div
                ref="promotionCardEl"
                class="w-full max-w-[19rem] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 shadow-2xl"
            >
                <p class="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    {{ t('game.promotionTitle') }}
                </p>
                <div class="grid grid-cols-4 gap-1.5 sm:gap-2">
                    <button
                        v-for="option in promotionOptions"
                        :key="option.code"
                        type="button"
                        class="flex aspect-square items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-1 transition hover:border-sky-500/60 hover:bg-[var(--surface-hover)] focus:outline-none focus:ring-2 focus:ring-sky-500"
                        :title="option.label"
                        :aria-label="option.label"
                        @click="choosePromotion(option.code)"
                    >
                        <img :src="option.src" alt="" draggable="false" class="h-full w-full select-none" />
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>
