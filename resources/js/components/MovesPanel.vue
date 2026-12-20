<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    GalleryHorizontal,
    Pause,
    Play,
    Rows3,
    SkipForward,
    Table2,
} from '@lucide/vue';
import {
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_MARKS,
    formatEval,
    localizedSan,
} from '../chessUtils';
import { reviewMoveComment } from '../reviewComment';

const props = defineProps({
    moves: { type: Array, default: () => [] },
    reviewAnalysis: { type: Object, default: null },
    reviewPlaying: { type: Boolean, default: false },
    reviewKeyPly: { type: Number, default: null },
    reviewSpeed: { type: Number, default: 1500 },
    startNumber: { type: Number, default: 1 },
    viewIndex: { type: Number, default: 0 },
    disabled: { type: Boolean, default: false },
});

const emit = defineEmits(['select', 'review-play', 'review-pause', 'review-continue', 'change-speed']);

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

const keyMomentPlies = computed(
    () =>
        new Set(
            (props.reviewAnalysis?.key_moments || [])
                .map((moment) => Number(moment?.ply))
                .filter((ply) => Number.isFinite(ply)),
        ),
);

function reviewMoveAt(index) {
    return props.reviewAnalysis?.moves?.[index] || null;
}

function classificationFor(move, index) {
    return move?.evaluation?.classification || reviewMoveAt(index)?.classification || null;
}

function evalValueFor(move, index) {
    return move?.evaluation?.eval_after_white ?? reviewMoveAt(index)?.eval_after_white ?? null;
}

function isKeyMoment(index) {
    return keyMomentPlies.value.has(index + 1);
}

function bestAlternativeFor(move, index) {
    const best = reviewMoveAt(index)?.best_move || move?.evaluation?.best_move;
    if (!best?.san) return null;
    if (best.san === move?.san) return null;
    if (best.uci && move?.uci && best.uci === move.uci) return null;
    return formatSan(best.san);
}

function moveTitle(move, index) {
    const base = move?.description || formatSan(move?.san);
    const parts = [];
    if (isKeyMoment(index)) parts.push(t('gameAnalysis.keyMomentBadge'));
    if (bestAlternativeFor(move, index)) {
        parts.push(`${t('game.bestMove')} ${bestAlternativeFor(move, index)}`);
    }
    parts.push(base);
    return parts.join(' · ');
}

const hasReviewPlayback = computed(
    () => Boolean(props.reviewAnalysis?.moves?.length) && !props.disabled,
);
const reviewPlayingTotal = computed(() => props.reviewAnalysis?.moves?.length || props.moves.length);
const reviewAtEnd = computed(
    () => reviewPlayingTotal.value > 0 && props.viewIndex >= reviewPlayingTotal.value,
);
const reviewButtonLabel = computed(() => {
    if (props.reviewKeyPly !== null) return t('gameAnalysis.continue');
    if (props.reviewPlaying) return t('gameAnalysis.pause');
    return reviewAtEnd.value ? t('gameAnalysis.restart') : t('gameAnalysis.play');
});

function toggleReviewPlayback() {
    if (props.reviewKeyPly !== null) emit('review-continue');
    else if (props.reviewPlaying) emit('review-pause');
    else emit('review-play');
}

const keyMove = computed(() => {
    if (props.reviewKeyPly === null || props.reviewKeyPly === undefined) return null;
    return props.reviewAnalysis?.moves?.[props.reviewKeyPly - 1] || null;
});
const keyMoveComment = computed(() => reviewMoveComment(keyMove.value, t, locale.value));

function moveEvalLabel(move, index) {
    const value = evalValueFor(move, index);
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
            <div class="flex flex-wrap items-center gap-1">
                <label
                    v-if="hasReviewPlayback"
                    class="mr-0.5 flex items-center gap-1 text-[10px] text-[var(--muted)]"
                >
                    <span class="hidden sm:inline">{{ t('gameAnalysis.speed') }}</span>
                    <select
                        :value="reviewSpeed"
                        :aria-label="t('gameAnalysis.speed')"
                        class="rounded-md border border-[var(--line)] bg-[var(--surface-inset)] px-1.5 py-0.5 text-[10px] text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                        @change="emit('change-speed', Number($event.target.value))"
                    >
                        <option :value="2200">{{ t('gameAnalysis.speedSlow') }}</option>
                        <option :value="1500">{{ t('gameAnalysis.speedNormal') }}</option>
                        <option :value="800">{{ t('gameAnalysis.speedFast') }}</option>
                    </select>
                </label>
                <button
                    v-if="hasReviewPlayback"
                    type="button"
                    :title="reviewButtonLabel"
                    :aria-label="reviewButtonLabel"
                    class="mr-0.5 flex h-6 w-6 items-center justify-center rounded-md border border-sky-500/35 bg-sky-500/15 text-[var(--accent)] transition hover:bg-sky-500/25"
                    @click="toggleReviewPlayback"
                >
                    <SkipForward v-if="reviewKeyPly !== null" class="h-3.5 w-3.5" aria-hidden="true" />
                    <Pause v-else-if="reviewPlaying" class="h-3.5 w-3.5" aria-hidden="true" />
                    <Play v-else class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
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
            v-if="keyMove"
            class="mb-2 rounded-lg border border-[var(--line-soft)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--ink-soft)]"
        >
            <span class="font-mono font-semibold text-[var(--ink-strong)]">
                {{ formatSan(keyMove.san) }}
            </span>
            · {{ keyMoveComment }}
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
                    :class="[
                        viewIndex - 1 === pair.w.index
                            ? 'bg-sky-500/25 text-[var(--accent)]'
                            : isKeyMoment(pair.w.index)
                              ? 'bg-amber-500/10'
                              : '',
                    ]"
                    :title="moveTitle(pair.w.move, pair.w.index)"
                    @click="select(pair.w.index + 1)"
                >
                    {{ formatSan(pair.w.move.san) }}
                    <span
                        v-if="classificationFor(pair.w.move, pair.w.index)"
                        class="ml-0.5 font-bold"
                        :style="{
                            color: classArrowColor(
                                classificationFor(pair.w.move, pair.w.index),
                            ),
                        }"
                        :title="classificationLabel(classificationFor(pair.w.move, pair.w.index))"
                    >{{ classMark(classificationFor(pair.w.move, pair.w.index)) }}</span>
                    <span
                        v-if="isKeyMoment(pair.w.index)"
                        class="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-400 align-middle"
                        aria-hidden="true"
                    ></span>
                </button>
                <button
                    v-if="pair.b"
                    type="button"
                    :disabled="disabled"
                    :data-active-move="viewIndex - 1 === pair.b.index ? 'true' : undefined"
                    class="ml-1 rounded px-1 py-0.5 transition hover:bg-[var(--surface-hover)]"
                    :class="[
                        viewIndex - 1 === pair.b.index
                            ? 'bg-sky-500/25 text-[var(--accent)]'
                            : isKeyMoment(pair.b.index)
                              ? 'bg-amber-500/10'
                              : '',
                    ]"
                    :title="moveTitle(pair.b.move, pair.b.index)"
                    @click="select(pair.b.index + 1)"
                >
                    {{ formatSan(pair.b.move.san) }}
                    <span
                        v-if="classificationFor(pair.b.move, pair.b.index)"
                        class="ml-0.5 font-bold"
                        :style="{
                            color: classArrowColor(
                                classificationFor(pair.b.move, pair.b.index),
                            ),
                        }"
                        :title="classificationLabel(classificationFor(pair.b.move, pair.b.index))"
                    >{{ classMark(classificationFor(pair.b.move, pair.b.index)) }}</span>
                    <span
                        v-if="isKeyMoment(pair.b.index)"
                        class="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-400 align-middle"
                        aria-hidden="true"
                    ></span>
                </button>
            </span>
        </div>
        <div
            v-else
            ref="movesListEl"
            class="thin-scroll max-h-64 overflow-auto rounded-lg border border-[var(--line)]"
        >
            <table class="w-full table-fixed text-left font-mono text-xs text-[var(--ink-muted)]">
                <thead
                    class="sticky top-0 z-10 bg-[var(--surface-2)] text-[10px] uppercase tracking-wide text-[var(--muted)]"
                >
                    <tr>
                        <th scope="col" class="w-9 px-1.5 py-1.5 font-semibold">{{ t('game.moveNumber') }}</th>
                        <th scope="col" class="px-1.5 py-1.5 font-semibold">{{ t('common.white') }}</th>
                        <th scope="col" class="px-1.5 py-1.5 font-semibold">{{ t('common.black') }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="pair in movePairs"
                        :key="pair.n"
                        class="border-t border-[var(--line-soft)] align-top"
                    >
                        <td class="px-1.5 py-2 align-top tabular-nums text-[var(--muted-2)]">
                            {{ pair.n }}.
                        </td>
                        <td
                            v-for="side in ['w', 'b']"
                            :key="side"
                            class="min-w-0 overflow-hidden px-1 py-1 align-top"
                        >
                            <button
                                v-if="pair[side]"
                                type="button"
                                :disabled="disabled"
                                :data-active-move="
                                    viewIndex - 1 === pair[side].index ? 'true' : undefined
                                "
                                class="block w-full min-w-0 rounded-lg px-1.5 py-1.5 text-left transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed"
                                :class="
                                    viewIndex - 1 === pair[side].index
                                        ? 'bg-sky-500/15 ring-1 ring-inset ring-sky-500/30'
                                        : isKeyMoment(pair[side].index)
                                          ? 'bg-amber-500/5'
                                          : ''
                                "
                                :title="moveTitle(pair[side].move, pair[side].index)"
                                @click="select(pair[side].index + 1)"
                            >
                                <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span
                                        class="font-mono text-xs font-semibold"
                                        :class="
                                            viewIndex - 1 === pair[side].index
                                                ? 'text-[var(--accent)]'
                                                : 'text-[var(--ink-soft)]'
                                        "
                                    >
                                        {{ formatSan(pair[side].move.san) }}
                                    </span>
                                    <span
                                        v-if="classificationFor(pair[side].move, pair[side].index)"
                                        class="text-[10px] font-semibold"
                                        :style="{
                                            color: classArrowColor(
                                                classificationFor(pair[side].move, pair[side].index),
                                            ),
                                        }"
                                    >
                                        {{ classMark(classificationFor(pair[side].move, pair[side].index)) }}
                                        {{
                                            classificationLabel(
                                                classificationFor(pair[side].move, pair[side].index),
                                            )
                                        }}
                                    </span>
                                    <span
                                        v-if="isKeyMoment(pair[side].index)"
                                        class="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warn)] ring-1 ring-inset ring-amber-500/25"
                                    >
                                        {{ t('gameAnalysis.keyMomentBadge') }}
                                    </span>
                                    <span
                                        v-if="evalValueFor(pair[side].move, pair[side].index)"
                                        class="ml-auto text-[10px] tabular-nums text-[var(--muted)]"
                                    >
                                        {{ moveEvalLabel(pair[side].move, pair[side].index) }}
                                    </span>
                                </span>
                                <span
                                    v-if="pair[side].move.description"
                                    class="mt-0.5 block truncate font-sans text-[11px] text-[var(--muted)]"
                                >
                                    {{ pair[side].move.description }}
                                </span>
                                <span
                                    v-if="bestAlternativeFor(pair[side].move, pair[side].index)"
                                    class="mt-0.5 block truncate font-sans text-[10px] text-[var(--muted)]"
                                >
                                    {{ t('game.bestMove') }}
                                    <span class="font-semibold text-[var(--ink-soft)]">
                                        {{ bestAlternativeFor(pair[side].move, pair[side].index) }}
                                    </span>
                                </span>
                                <span
                                    v-if="pair[side].move.from && pair[side].move.to"
                                    class="mt-0.5 block text-[10px] text-[var(--muted-2)]"
                                >
                                    {{ moveSquaresLabel(pair[side].move) }}
                                </span>
                            </button>
                            <span v-else class="block px-2 py-1.5 text-[var(--muted-2)]">—</span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
</template>
