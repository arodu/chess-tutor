<script setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Eraser, RotateCcw, Trash2 } from '@lucide/vue';
import { evaluatePosition } from '../chessUtils';
import { settings } from '../settings';
import { getBoardTheme } from '../themes/boards';

const { t } = useI18n();

const props = defineProps({
    fen: { type: String, default: '' },
    orientation: { type: String, default: 'white' },
});

const emit = defineEmits(['update:fen']);

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const base = import.meta.env.BASE_URL || '/';
const boardTheme = computed(() => getBoardTheme(settings.boardTheme));
const VALID_PIECES = new Set(['p', 'n', 'b', 'r', 'q', 'k']);
const PALETTE = [
    { color: 'w', type: 'k' },
    { color: 'w', type: 'q' },
    { color: 'w', type: 'r' },
    { color: 'w', type: 'b' },
    { color: 'w', type: 'n' },
    { color: 'w', type: 'p' },
    { color: 'b', type: 'k' },
    { color: 'b', type: 'q' },
    { color: 'b', type: 'r' },
    { color: 'b', type: 'b' },
    { color: 'b', type: 'n' },
    { color: 'b', type: 'p' },
];

const pieces = ref({});
const selected = ref(null);
const tool = ref(null);
const dragFrom = ref(null);

const whitePalette = PALETTE.filter((p) => p.color === 'w');
const blackPalette = PALETTE.filter((p) => p.color === 'b');

function parsePlacement(fen) {
    const placement = (fen || '').trim().split(/\s+/)[0];
    if (!placement) return null;

    const rows = placement.split('/');
    if (rows.length !== 8) return null;

    const map = {};
    let ok = true;
    rows.forEach((row, rowIndex) => {
        let file = 0;
        const rank = 8 - rowIndex;
        for (const ch of row) {
            if (ch >= '1' && ch <= '8') {
                file += Number(ch);
            } else if (VALID_PIECES.has(ch.toLowerCase())) {
                if (file < 8) {
                    map[`${files[file]}${rank}`] = {
                        type: ch.toLowerCase(),
                        color: ch === ch.toUpperCase() ? 'w' : 'b',
                    };
                }
                file++;
            } else {
                ok = false;
            }
        }
        if (file !== 8) ok = false;
    });

    return ok ? map : null;
}

function placementFromPieces(map) {
    const rows = [];
    for (let rank = 8; rank >= 1; rank--) {
        let row = '';
        let empty = 0;
        for (const file of files) {
            const piece = map[`${file}${rank}`];
            if (!piece) {
                empty++;
                continue;
            }
            if (empty > 0) {
                row += String(empty);
                empty = 0;
            }
            row += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
        }
        if (empty > 0) row += String(empty);
        rows.push(row);
    }
    return rows.join('/');
}

function castlingFromPieces(map) {
    const at = (square, color, type) =>
        map[square] && map[square].color === color && map[square].type === type;

    let rights = '';
    if (at('e1', 'w', 'k')) {
        if (at('h1', 'w', 'r')) rights += 'K';
        if (at('a1', 'w', 'r')) rights += 'Q';
    }
    if (at('e8', 'b', 'k')) {
        if (at('h8', 'b', 'r')) rights += 'k';
        if (at('a8', 'b', 'r')) rights += 'q';
    }
    return rights || '-';
}

const meta = computed(() => {
    const parts = (props.fen || '').trim().split(/\s+/);
    const fullmove = /^\d+$/.test(parts[5] || '') && Number(parts[5]) > 0 ? parts[5] : '1';

    return {
        turn: parts[1] === 'b' ? 'b' : 'w',
        fullmove,
    };
});

function fenForPieces(map) {
    const placement = placementFromPieces(map);
    return `${placement} ${meta.value.turn} ${castlingFromPieces(map)} - 0 ${meta.value.fullmove}`;
}

function emitFen(map) {
    emit('update:fen', fenForPieces(map));
}

const sense = computed(() => evaluatePosition(fenForPieces(pieces.value), t));

const senseClasses = computed(() => {
    if (sense.value.status === 'ok') return 'border-emerald-500/30 bg-emerald-500/10 text-[var(--ok)]';
    if (sense.value.status === 'warning') return 'border-amber-500/30 bg-amber-500/10 text-[var(--warn)]';
    return 'border-red-500/30 bg-red-500/10 text-[var(--danger)]';
});


function setPieces(map) {
    pieces.value = map;
}

watch(
    () => props.fen,
    (value) => {
        const parsed = parsePlacement(value);
        if (!parsed) return;
        if (placementFromPieces(parsed) !== placementFromPieces(pieces.value)) {
            setPieces(parsed);
            selected.value = null;
        }
    },
    { immediate: true },
);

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
                piece: pieces.value[square] || null,
                isSelected: selected.value === square,
                fileLabel: (props.orientation === 'white' ? r === 7 : r === 0) ? files[fileIdx] : null,
                rankLabel: (props.orientation === 'white' ? c === 0 : c === 7) ? String(rank) : null,
            });
        }
    }
    return list;
});

function updatePieceMap(mutator) {
    const next = { ...pieces.value };
    mutator(next);
    setPieces(next);
    emitFen(next);
}

function movePiece(from, to) {
    if (!from || !to || from === to || !pieces.value[from]) return;
    updatePieceMap((next) => {
        const piece = next[from];
        delete next[from];
        next[to] = piece;
    });
    selected.value = null;
}

function onSquareClick(square) {
    if (tool.value === 'erase') {
        if (pieces.value[square]) {
            updatePieceMap((next) => {
                delete next[square];
            });
            selected.value = null;
        }
        return;
    }

    if (tool.value) {
        updatePieceMap((next) => {
            next[square] = { ...tool.value };
        });
        selected.value = null;
        return;
    }

    if (selected.value) {
        if (selected.value === square) {
            selected.value = null;
            return;
        }
        movePiece(selected.value, square);
        return;
    }

    if (pieces.value[square]) {
        selected.value = square;
    }
}

function toggleTool(value) {
    if (value === 'erase') {
        tool.value = tool.value === 'erase' ? null : 'erase';
    } else {
        const same =
            tool.value &&
            tool.value !== 'erase' &&
            tool.value.color === value.color &&
            tool.value.type === value.type;
        tool.value = same ? null : { ...value };
    }
    selected.value = null;
}

function isToolActive(value) {
    if (value === 'erase') return tool.value === 'erase';
    return (
        tool.value &&
        tool.value !== 'erase' &&
        tool.value.color === value.color &&
        tool.value.type === value.type
    );
}

function onDragStart(square, event) {
    if (!pieces.value[square] || tool.value) {
        event.preventDefault();
        return;
    }
    dragFrom.value = square;
    selected.value = square;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', square);
}

function onDragEnd() {
    dragFrom.value = null;
}

function onDrop(square, event) {
    const from = dragFrom.value || event.dataTransfer?.getData('text/plain');
    if (from && pieces.value[from]) {
        movePiece(from, square);
    }
    dragFrom.value = null;
}

function onEraseDrop(event) {
    const from = dragFrom.value || event.dataTransfer?.getData('text/plain');
    if (from && pieces.value[from]) {
        updatePieceMap((next) => {
            delete next[from];
        });
    }
    dragFrom.value = null;
    selected.value = null;
}

function resetStart() {
    setPieces(parsePlacement(START_FEN) || {});
    selected.value = null;
    tool.value = null;
    emit('update:fen', START_FEN);
}

function clearBoard() {
    setPieces({});
    selected.value = null;
    tool.value = null;
    emit('update:fen', '8/8/8/8/8/8/8/8 w - - 0 1');
}

const pieceCount = computed(() => Object.keys(pieces.value).length);
const pieceCountLabel = computed(() =>
    pieceCount.value === 1
        ? t('board.pieceOne', { count: pieceCount.value })
        : t('board.pieceMany', { count: pieceCount.value }),
);

const hintText = computed(() => {
    if (tool.value === 'erase') return t('board.hintErase');
    if (tool.value) return t('board.hintPlace');
    return t('board.hintMove');
});
</script>

<template>
    <div>
        <div class="mb-3 flex flex-wrap items-center gap-1.5">
            <div class="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] p-1">
                <button
                    v-for="p in whitePalette"
                    :key="`w-${p.type}`"
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-md transition hover:brightness-105"
                    :style="{ backgroundColor: boardTheme.light }"
                    :class="isToolActive(p) ? 'ring-2 ring-sky-400' : ''"
                    :title="t('board.addWhiteTitle', { piece: p.type.toUpperCase() })"
                    @click="toggleTool(p)"
                >
                    <img
                        :src="`${base}pieces/${settings.pieceSet}/w${p.type.toUpperCase()}.svg`"
                        alt=""
                        draggable="false"
                        class="h-6 w-6 select-none"
                    />
                </button>
            </div>

            <div class="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] p-1">
                <button
                    v-for="p in blackPalette"
                    :key="`b-${p.type}`"
                    type="button"
                    class="flex h-8 w-8 items-center justify-center rounded-md transition hover:brightness-105"
                    :style="{ backgroundColor: boardTheme.light }"
                    :class="isToolActive(p) ? 'ring-2 ring-sky-400' : ''"
                    :title="t('board.addBlackTitle', { piece: p.type.toUpperCase() })"
                    @click="toggleTool(p)"
                >
                    <img
                        :src="`${base}pieces/${settings.pieceSet}/b${p.type.toUpperCase()}.svg`"
                        alt=""
                        draggable="false"
                        class="h-6 w-6 select-none"
                    />
                </button>
            </div>

            <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition"
                :class="
                    isToolActive('erase')
                        ? 'border-red-400/60 bg-red-500/20 text-[var(--danger)]'
                        : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)]'
                "
                :title="t('board.removeTitle')"
                @click="toggleTool('erase')"
                @dragover.prevent
                @drop.prevent="onEraseDrop"
            >
                <Eraser class="h-3.5 w-3.5" aria-hidden="true" />
                {{ t('board.remove') }}
            </button>
        </div>

        <div class="relative aspect-square w-full select-none overflow-hidden rounded-xl shadow-2xl ring-1 ring-[var(--line)]">
            <div class="grid h-full w-full grid-cols-8 grid-rows-8">
                <button
                    v-for="sq in squares"
                    :key="sq.square"
                    type="button"
                    class="relative flex items-center justify-center outline-none"
                    :style="{ backgroundColor: sq.isLight ? boardTheme.light : boardTheme.dark }"
                    :aria-label="sq.square"
                    :draggable="!!sq.piece && !tool"
                    @dragstart="onDragStart(sq.square, $event)"
                    @dragend="onDragEnd"
                    @dragover.prevent
                    @drop.prevent="onDrop(sq.square, $event)"
                    @click="onSquareClick(sq.square)"
                >
                    <div v-if="sq.isSelected" class="absolute inset-0 bg-sky-500/45"></div>

                    <img
                        v-if="sq.piece"
                        :src="`${base}pieces/${settings.pieceSet}/${sq.piece.color}${sq.piece.type.toUpperCase()}.svg`"
                        alt=""
                        draggable="false"
                        class="pointer-events-none relative z-10 h-[88%] w-[88%] select-none"
                        :class="
                            sq.piece.color === 'w'
                                ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]'
                                : 'drop-shadow-[0_1px_1px_rgba(255,255,255,0.12)]'
                        "
                    />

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
        </div>

        <div class="mt-3 rounded-xl border px-3 py-2.5 text-xs" :class="senseClasses" role="status" :aria-label="sense.title">
            <div class="flex items-start gap-2.5">
                <div
                    class="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-inset)] px-1.5 py-1.5 ring-1 ring-[var(--line-strong)]"
                    :title="sense.title"
                >
                    <span
                        class="h-2.5 w-2.5 rounded-full transition-all duration-300"
                        :class="
                            sense.status === 'invalid'
                                ? 'bg-red-500 shadow-[0_0_9px_2px_rgba(239,68,68,0.85)]'
                                : 'bg-red-500/20'
                        "
                    ></span>
                    <span
                        class="h-2.5 w-2.5 rounded-full transition-all duration-300"
                        :class="
                            sense.status === 'warning'
                                ? 'bg-amber-400 shadow-[0_0_9px_2px_rgba(245,158,11,0.9)]'
                                : 'bg-amber-400/20'
                        "
                    ></span>
                    <span
                        class="h-2.5 w-2.5 rounded-full transition-all duration-300"
                        :class="
                            sense.status === 'ok'
                                ? 'bg-emerald-400 shadow-[0_0_9px_2px_rgba(16,185,129,0.85)]'
                                : 'bg-emerald-400/20'
                        "
                    ></span>
                </div>
                <div class="min-w-0 flex-1">
                    <div class="font-semibold">{{ sense.title }}</div>
                    <ul v-if="sense.details.length" class="mt-1.5 list-disc space-y-0.5 pl-5 text-[11px] opacity-90">
                        <li v-for="(detail, index) in sense.details" :key="index">{{ detail }}</li>
                    </ul>
                </div>
            </div>
        </div>

        <div class="mt-2.5 flex items-start justify-between gap-2 text-[11px] text-[var(--muted-2)]">
            <span>{{ pieceCountLabel }} · {{ hintText }}</span>
        </div>

        <div class="mt-2 flex flex-wrap items-center gap-2">
            <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                @click="resetStart"
            >
                <RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
                {{ t('board.startPosition') }}
            </button>
            <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                @click="clearBoard"
            >
                <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                {{ t('board.clearBoard') }}
            </button>
        </div>
    </div>
</template>
