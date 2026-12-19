<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    ChevronLeft,
    ChevronRight,
    Pause,
    Play,
    RotateCcw,
    SkipForward,
} from '@lucide/vue';
import {
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_MARKS,
    localizedSan,
} from '../chessUtils';

const props = defineProps({
    analysis: { type: Object, default: null },
    currentPly: { type: Number, default: 0 },
    keyPly: { type: Number, default: null },
    playing: { type: Boolean, default: false },
    speed: { type: Number, default: 1500 },
});

const emit = defineEmits([
    'select',
    'prev',
    'next',
    'play',
    'pause',
    'continue',
    'change-speed',
]);
const { t, locale } = useI18n();
const listEl = ref(null);

const moves = computed(() => props.analysis?.moves || []);
const total = computed(() => moves.value.length);
const progressPly = computed(() => Math.min(Math.max(props.currentPly, 0), total.value));
const atEnd = computed(() => total.value > 0 && progressPly.value >= total.value);

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function classMark(classification) {
    return CLASSIFICATION_MARKS[classification] || '';
}

function classColor(classification) {
    return CLASSIFICATION_ARROW_COLORS[classification] || '#94a3b8';
}

function scrollActiveIntoView() {
    nextTick(() => {
        const container = listEl.value;
        if (!container) return;
        const active = container.querySelector('[data-active-move="true"]');
        if (!active) return;
        const containerRect = container.getBoundingClientRect();
        const activeRect = active.getBoundingClientRect();
        const left =
            container.scrollLeft +
            (activeRect.left - containerRect.left) -
            (containerRect.width - activeRect.width) / 2;
        container.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    });
}

watch([() => props.currentPly, () => props.analysis], scrollActiveIntoView);
onMounted(scrollActiveIntoView);
</script>

<template>
    <div class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-2 shadow-sm">
        <div class="flex items-center gap-1">
            <button
                type="button"
                :disabled="progressPly <= 0"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                :aria-label="t('game.prevMove')"
                :title="t('game.prevMove')"
                @click="emit('prev')"
            >
                <ChevronLeft class="h-4 w-4" aria-hidden="true" />
            </button>
            <div
                ref="listEl"
                class="thin-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
            >
                <button
                    v-for="move in moves"
                    :key="move.ply"
                    type="button"
                    :data-active-move="move.ply === progressPly ? 'true' : undefined"
                    class="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 font-mono text-[11px] transition"
                    :class="
                        move.ply === progressPly
                            ? 'bg-sky-500/15 text-[var(--accent)] ring-1 ring-inset ring-sky-500/30'
                            : 'text-[var(--ink-muted)] hover:bg-[var(--surface-hover)]'
                    "
                    :title="t(`classifications.${move.classification}`)"
                    @click="emit('select', move.ply)"
                >
                    <span v-if="move.color === 'w'" class="text-[10px] text-[var(--muted-2)]">
                        {{ move.move_number }}.
                    </span>
                    <span
                        class="font-semibold"
                        :class="move.ply === progressPly ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'"
                    >
                        {{ formatSan(move.san) }}
                    </span>
                    <span
                        v-if="classMark(move.classification)"
                        class="text-[10px] font-bold"
                        :style="{ color: classColor(move.classification) }"
                        aria-hidden="true"
                    >
                        {{ classMark(move.classification) }}
                    </span>
                </button>
            </div>
            <button
                type="button"
                :disabled="progressPly >= total"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-30"
                :aria-label="t('game.nextMove')"
                :title="t('game.nextMove')"
                @click="emit('next')"
            >
                <ChevronRight class="h-4 w-4" aria-hidden="true" />
            </button>
        </div>

        <div class="mt-1.5 flex items-center justify-between gap-2 px-0.5">
            <div class="flex items-center gap-1.5">
                <button
                    v-if="keyPly !== null"
                    type="button"
                    class="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-[var(--ok)] transition hover:bg-emerald-500/25"
                    @click="emit('continue')"
                >
                    <SkipForward class="h-3 w-3" aria-hidden="true" />
                    {{ t('gameAnalysis.continue') }}
                </button>
                <button
                    v-else-if="playing"
                    type="button"
                    class="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('pause')"
                >
                    <Pause class="h-3 w-3" aria-hidden="true" />
                    {{ t('gameAnalysis.pause') }}
                </button>
                <button
                    v-else
                    type="button"
                    class="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('play')"
                >
                    <RotateCcw v-if="atEnd" class="h-3 w-3" aria-hidden="true" />
                    <Play v-else class="h-3 w-3" aria-hidden="true" />
                    {{ atEnd ? t('gameAnalysis.restart') : t('gameAnalysis.play') }}
                </button>
            </div>
            <div class="flex items-center gap-2 text-[10px] text-[var(--muted)]">
                <span class="tabular-nums">{{ progressPly }}/{{ total }}</span>
                <label class="sr-only" for="mobile-review-speed">{{ t('gameAnalysis.speed') }}</label>
                <select
                    id="mobile-review-speed"
                    :value="speed"
                    class="rounded-md border border-[var(--line)] bg-[var(--surface-inset)] px-1 py-0.5 text-[10px] text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                    @change="emit('change-speed', Number($event.target.value))"
                >
                    <option :value="2200">{{ t('gameAnalysis.speedSlow') }}</option>
                    <option :value="1500">{{ t('gameAnalysis.speedNormal') }}</option>
                    <option :value="800">{{ t('gameAnalysis.speedFast') }}</option>
                </select>
            </div>
        </div>
    </div>
</template>
