<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    GalleryHorizontal,
    Rows3,
    Table2,
} from '@lucide/vue';
import {
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_MARKS,
    formatEval,
    localizedSan,
} from '../chessUtils';

const props = defineProps({
    moves: { type: Array, default: () => [] },
    startNumber: { type: Number, default: 1 },
    viewIndex: { type: Number, default: 0 },
    disabled: { type: Boolean, default: false },
});

const emit = defineEmits(['select']);

const { t, locale } = useI18n();
const movesView = ref('single');
const movesListEl = ref(null);

const movesViewOptions = [
    { id: 'single', labelKey: 'game.movesViewSingle', icon: GalleryHorizontal },
    { id: 'wrap', labelKey: 'game.movesViewWrap', icon: Rows3 },
    { id: 'table', labelKey: 'game.movesViewTable', icon: Table2 },
];

const movePairs = computed(() => {
    const pairs = [];
    let number = props.startNumber;
    let pendingWhite = null;

    props.moves.forEach((move, index) => {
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

const moveRows = computed(() =>
    movePairs.value.flatMap((pair) => {
        const rows = [];
        if (pair.w) {
            rows.push({
                ...pair.w,
                moveNumber: `${pair.n}.`,
                colorLabel: t('common.white'),
                side: 'white',
            });
        }
        if (pair.b) {
            rows.push({
                ...pair.b,
                moveNumber: `${pair.n}...`,
                colorLabel: t('common.black'),
                side: 'black',
            });
        }
        return rows;
    }),
);

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function classificationLabel(classification) {
    return t(`classifications.${classification}`);
}

function classArrowColor(classification) {
    return CLASSIFICATION_ARROW_COLORS[classification] || '#f59e0b';
}

function classMark(classification) {
    return CLASSIFICATION_MARKS[classification] || '';
}

function moveSquaresLabel(move) {
    if (move?.from && move?.to) {
        const promotion = move.promotion ? `=${String(move.promotion).toUpperCase()}` : '';
        return `${move.from} → ${move.to}${promotion}`;
    }
    return move?.uci || '—';
}

function moveEvalLabel(move) {
    const value = move?.evaluation?.eval_after_white;
    return value ? formatEval(value, 'w') : '—';
}

function select(index) {
    if (props.disabled) return;
    emit('select', index);
}

function scrollActiveMoveIntoView() {
    nextTick(() => {
        const container = movesListEl.value;
        if (!container) return;
        const active = container.querySelector('[data-active-move="true"]');
        if (movesView.value === 'single') {
            if (!active) {
                container.scrollTo({ left: 0, behavior: 'auto' });
                return;
            }
            const containerRect = container.getBoundingClientRect();
            const activeRect = active.getBoundingClientRect();
            const left =
                container.scrollLeft +
                (activeRect.left - containerRect.left) -
                (containerRect.width - activeRect.width) / 2;
            container.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
            return;
        }
        if (!active) return;
        const containerRect = container.getBoundingClientRect();
        const activeRect = active.getBoundingClientRect();
        const top =
            container.scrollTop +
            (activeRect.top - containerRect.top) -
            (containerRect.height - activeRect.height) / 2;
        container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    });
}

watch([() => props.viewIndex, movesView, () => props.moves], scrollActiveMoveIntoView);
onMounted(scrollActiveMoveIntoView);
</script>

<template>
    <div v-if="movePairs.length" class="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
                <span
                    class="hidden text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)] lg:inline"
                >
                    {{ t('game.moves') }}
                </span>
                <div
                    class="inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-0.5"
                    role="group"
                    :aria-label="t('game.movesView')"
                >
                    <button
                        v-for="option in movesViewOptions"
                        :key="option.id"
                        type="button"
                        :title="t(option.labelKey)"
                        :aria-label="t(option.labelKey)"
                        :aria-pressed="movesView === option.id"
                        class="flex h-6 w-6 items-center justify-center rounded-md transition"
                        :class="
                            movesView === option.id
                                ? 'bg-[var(--surface)] text-[var(--accent)] shadow-sm ring-1 ring-inset ring-[var(--line)]'
                                : 'text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)]'
                        "
                        @click="movesView = option.id"
                    >
                        <component :is="option.icon" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <div class="flex items-center gap-1">
                <button
                    type="button"
                    :title="t('game.goStart')"
                    :aria-label="t('game.goStart')"
                    :disabled="disabled || viewIndex === 0"
                    class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                    @click="select(0)"
                >
                    <ChevronsLeft class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    :title="t('game.prevMove')"
                    :aria-label="t('game.prevMove')"
                    :disabled="disabled || viewIndex === 0"
                    class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                    @click="select(viewIndex - 1)"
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
                    :disabled="disabled || viewIndex >= moves.length"
                    class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                    @click="select(viewIndex + 1)"
                >
                    <ChevronRight class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    :title="t('game.goEnd')"
                    :aria-label="t('game.goEnd')"
                    :disabled="disabled || viewIndex >= moves.length"
                    class="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                    @click="select(moves.length)"
                >
                    <ChevronsRight class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
            </div>
        </div>

        <div
            v-if="movesView !== 'table'"
            ref="movesListEl"
            class="thin-scroll font-mono text-xs text-[var(--ink-muted)]"
            :class="
                movesView === 'single'
                    ? 'flex flex-nowrap items-center gap-3 overflow-x-auto whitespace-nowrap pb-1'
                    : 'flex max-h-28 flex-wrap content-start gap-x-3 gap-y-1 overflow-y-auto'
            "
        >
            <span v-for="pair in movePairs" :key="pair.n" class="shrink-0 whitespace-nowrap">
                <span class="text-[var(--muted-2)]">{{ pair.n }}.</span>
                <button
                    v-if="pair.w"
                    type="button"
                    :disabled="disabled"
                    :data-active-move="viewIndex - 1 === pair.w.index ? 'true' : undefined"
                    class="ml-1 rounded px-1 py-0.5 transition hover:bg-[var(--surface-hover)]"
                    :class="viewIndex - 1 === pair.w.index ? 'bg-sky-500/25 text-[var(--accent)]' : ''"
                    :title="pair.w.move.description || formatSan(pair.w.move.san)"
                    @click="select(pair.w.index + 1)"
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
                    :disabled="disabled"
                    :data-active-move="viewIndex - 1 === pair.b.index ? 'true' : undefined"
                    class="ml-1 rounded px-1 py-0.5 transition hover:bg-[var(--surface-hover)]"
                    :class="viewIndex - 1 === pair.b.index ? 'bg-sky-500/25 text-[var(--accent)]' : ''"
                    :title="pair.b.move.description || formatSan(pair.b.move.san)"
                    @click="select(pair.b.index + 1)"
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
        <div
            v-else
            ref="movesListEl"
            class="thin-scroll max-h-64 overflow-auto rounded-lg border border-[var(--line)]"
        >
            <table class="w-full min-w-[620px] text-left font-mono text-xs text-[var(--ink-muted)]">
                <thead
                    class="sticky top-0 z-10 bg-[var(--surface-2)] text-[10px] uppercase tracking-wide text-[var(--muted)]"
                >
                    <tr>
                        <th scope="col" class="px-2 py-1.5 font-semibold">{{ t('game.moveNumber') }}</th>
                        <th scope="col" class="px-2 py-1.5 font-semibold">{{ t('game.moveSide') }}</th>
                        <th scope="col" class="px-2 py-1.5 font-semibold">{{ t('game.moveSan') }}</th>
                        <th scope="col" class="px-2 py-1.5 font-semibold">{{ t('game.moveClassification') }}</th>
                        <th scope="col" class="px-2 py-1.5 font-semibold">{{ t('game.moveEval') }}</th>
                        <th scope="col" class="px-2 py-1.5 font-semibold">{{ t('game.moveSquares') }}</th>
                        <th scope="col" class="px-2 py-1.5 font-semibold">{{ t('game.moveDescription') }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="row in moveRows"
                        :key="`${row.index}-${row.side}`"
                        :data-active-move="viewIndex - 1 === row.index ? 'true' : undefined"
                        class="border-t border-[var(--line-soft)] transition"
                        :class="[
                            viewIndex - 1 === row.index ? 'bg-sky-500/15' : 'hover:bg-[var(--surface-hover)]',
                            disabled ? 'cursor-default' : 'cursor-pointer',
                        ]"
                        @click="select(row.index + 1)"
                    >
                        <td class="whitespace-nowrap px-2 py-1.5 tabular-nums text-[var(--muted-2)]">
                            {{ row.moveNumber }}
                        </td>
                        <td
                            class="whitespace-nowrap px-2 py-1.5 text-[11px] font-semibold"
                            :class="row.side === 'white' ? 'text-[var(--accent)]' : 'text-[var(--violet)]'"
                        >
                            {{ row.colorLabel }}
                        </td>
                        <td class="whitespace-nowrap px-2 py-1.5">
                            <button
                                type="button"
                                :disabled="disabled"
                                class="rounded px-1.5 py-0.5 font-semibold transition hover:bg-[var(--surface-hover)]"
                                :class="
                                    viewIndex - 1 === row.index
                                        ? 'bg-sky-500/25 text-[var(--accent)]'
                                        : 'text-[var(--ink-soft)]'
                                "
                                :title="row.move.description || formatSan(row.move.san)"
                                @click.stop="select(row.index + 1)"
                            >
                                {{ formatSan(row.move.san) }}
                                <span
                                    v-if="row.move.evaluation"
                                    class="ml-0.5 font-bold"
                                    :style="{ color: classArrowColor(row.move.evaluation.classification) }"
                                    :title="classificationLabel(row.move.evaluation.classification)"
                                >{{ classMark(row.move.evaluation.classification) }}</span>
                            </button>
                        </td>
                        <td class="whitespace-nowrap px-2 py-1.5">
                            <span
                                v-if="row.move.evaluation"
                                class="text-[11px] font-semibold"
                                :style="{ color: classArrowColor(row.move.evaluation.classification) }"
                            >
                                {{ classificationLabel(row.move.evaluation.classification) }}
                            </span>
                            <span v-else class="text-[var(--muted-2)]">—</span>
                        </td>
                        <td class="whitespace-nowrap px-2 py-1.5 tabular-nums">
                            {{ moveEvalLabel(row.move) }}
                        </td>
                        <td class="whitespace-nowrap px-2 py-1.5">{{ moveSquaresLabel(row.move) }}</td>
                        <td class="px-2 py-1.5 font-sans text-[11px] text-[var(--muted)]">
                            <span class="block max-w-[260px] truncate" :title="row.move.description || ''">
                                {{ row.move.description || '—' }}
                            </span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
</template>
