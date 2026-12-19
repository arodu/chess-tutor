<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { LoaderCircle, X } from '@lucide/vue';
import {
    CLASSIFICATION_MARKS,
    CLASSIFICATION_STYLES,
    formatEval,
    localizedSan,
} from '../chessUtils';
import { reviewMoveComment } from '../reviewComment';

const props = defineProps({
    move: { type: Object, default: null },
    loading: { type: Boolean, default: false },
    accuracy: { type: [Number, String], default: null },
});

const emit = defineEmits(['close']);
const { t, locale } = useI18n();

const comment = computed(() => reviewMoveComment(props.move, t, locale.value));

const moveLabel = computed(() => {
    const move = props.move;
    if (!move) return '';
    const number = move.color === 'b' ? `${move.move_number}...` : `${move.move_number}.`;
    return `${number} ${localizedSan(move.san, locale.value)}`;
});

const evalText = computed(() => {
    const value = props.move?.eval_after_white;
    return value ? formatEval(value, 'w') : '—';
});

const hasAccuracy = computed(
    () => props.accuracy !== null && props.accuracy !== undefined && props.accuracy !== '',
);

function classStyle(classification) {
    return CLASSIFICATION_STYLES[classification] || CLASSIFICATION_STYLES.good;
}

function classMark(classification) {
    return CLASSIFICATION_MARKS[classification] || '';
}
</script>

<template>
    <div class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 shadow-sm">
        <div v-if="loading" class="flex items-center gap-2 text-xs text-[var(--muted)]">
            <LoaderCircle class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {{ t('gameAnalysis.reviewAnalyzing') }}
        </div>
        <template v-else-if="!move">
            <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                    <h2 class="text-sm font-semibold text-[var(--ink-strong)]">
                        {{ t('gameAnalysis.reviewIntroTitle') }}
                    </h2>
                    <p class="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                        {{ t('gameAnalysis.reviewIntroBody') }}
                    </p>
                </div>
                <button
                    type="button"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)]"
                    :aria-label="t('gameAnalysis.reviewClose')"
                    :title="t('gameAnalysis.reviewClose')"
                    @click="emit('close')"
                >
                    <X class="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
            <p
                v-if="hasAccuracy"
                class="mt-2 inline-flex rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]"
            >
                {{ t('gameAnalysis.accuracyLabel', { value: accuracy }) }}
            </p>
        </template>
        <template v-else>
            <div class="flex items-start justify-between gap-2">
                <div class="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                        class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset"
                        :class="classStyle(move.classification)"
                    >
                        <span aria-hidden="true">{{ classMark(move.classification) }}</span>
                        {{ t(`classifications.${move.classification}`) }}
                    </span>
                    <span class="font-mono text-xs font-bold text-[var(--ink-strong)]">
                        {{ moveLabel }}
                    </span>
                    <span class="font-mono text-[10px] tabular-nums text-[var(--muted-2)]">
                        {{ evalText }}
                    </span>
                </div>
                <button
                    type="button"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)]"
                    :aria-label="t('gameAnalysis.reviewClose')"
                    :title="t('gameAnalysis.reviewClose')"
                    @click="emit('close')"
                >
                    <X class="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
            <p class="mt-1.5 text-xs leading-relaxed text-[var(--ink-soft)]">{{ comment }}</p>
        </template>
    </div>
</template>
