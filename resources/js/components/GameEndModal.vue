<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { LoaderCircle, Star, Trophy, X } from '@lucide/vue';
import { CLASSIFICATION_MARKS, CLASSIFICATION_STYLES } from '../chessUtils';

const props = defineProps({
    open: { type: Boolean, default: false },
    title: { type: String, default: '' },
    reason: { type: String, default: '' },
    result: { type: String, default: '' },
    counts: { type: Object, default: null },
    accuracy: { type: [Number, String], default: null },
    loading: { type: Boolean, default: false },
    reviewAvailable: { type: Boolean, default: true },
});

const emit = defineEmits(['close', 'review']);
const { t } = useI18n();

const classificationOrder = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'];

const entries = computed(() => {
    const counts = props.counts;
    if (!counts) return [];
    return classificationOrder
        .filter((key) => (counts[key] || 0) > 0)
        .map((key) => ({
            key,
            count: counts[key],
            label: t(`classifications.${key}`),
            mark: CLASSIFICATION_MARKS[key] || '',
            classes: CLASSIFICATION_STYLES[key] || CLASSIFICATION_STYLES.good,
        }));
});

const hasAccuracy = computed(
    () => props.accuracy !== null && props.accuracy !== undefined && props.accuracy !== '',
);

function onKeydown(event) {
    if (event.key === 'Escape' && props.open) emit('close');
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
    <div
        v-if="open"
        class="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-4"
        @click.self="emit('close')"
    >
        <div
            class="max-h-[calc(100dvh-1.5rem)] w-full max-w-sm overflow-y-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl sm:max-h-[calc(100dvh-2rem)]"
            role="dialog"
            aria-modal="true"
            :aria-label="title"
        >
            <div class="relative text-center">
                <button
                    type="button"
                    class="absolute right-0 top-0 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)]"
                    :aria-label="t('common.close')"
                    :title="t('common.close')"
                    @click="emit('close')"
                >
                    <X class="h-4 w-4" aria-hidden="true" />
                </button>
                <span
                    class="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/10 text-[var(--warn)] ring-1 ring-inset ring-amber-500/25"
                    aria-hidden="true"
                >
                    <Trophy class="h-5 w-5" />
                </span>
                <h2 class="mt-3 text-xl font-bold tracking-tight text-[var(--ink-strong)]">
                    {{ title }}
                </h2>
                <p class="mt-1 text-sm text-[var(--muted)]">{{ reason }}</p>
                <span
                    v-if="result"
                    class="mt-2 inline-flex rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]"
                >
                    {{ result }}
                </span>
            </div>

            <p
                v-if="loading"
                class="mt-4 flex items-center justify-center gap-2 text-xs text-[var(--muted)]"
            >
                <LoaderCircle class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                {{ t('gameAnalysis.loadingCached') }}
            </p>
            <div v-else-if="entries.length" class="mt-4 space-y-3">
                <div
                    v-if="hasAccuracy"
                    class="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-xs"
                >
                    <span class="text-[var(--muted)]">{{ t('game.endAccuracy') }}</span>
                    <span class="font-bold tabular-nums text-[var(--ink-strong)]">
                        {{ accuracy }}%
                    </span>
                </div>
                <div class="grid grid-cols-3 gap-2">
                    <div
                        v-for="entry in entries"
                        :key="entry.key"
                        class="rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-2 py-2 text-center"
                    >
                        <span
                            class="mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-inset"
                            :class="entry.classes"
                            aria-hidden="true"
                        >
                            {{ entry.mark }}
                        </span>
                        <div class="mt-1 text-base font-bold tabular-nums leading-none text-[var(--ink-strong)]">
                            {{ entry.count }}
                        </div>
                        <div class="mt-1 truncate text-[10px] leading-tight text-[var(--muted)]">
                            {{ entry.label }}
                        </div>
                    </div>
                </div>
            </div>
            <p v-else class="mt-4 text-center text-xs leading-relaxed text-[var(--muted)]">
                {{ t('game.endNoStats') }}
            </p>

            <div class="mt-5 space-y-2">
                <button
                    v-if="reviewAvailable"
                    type="button"
                    class="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
                    @click="emit('review')"
                >
                    <Star class="h-4 w-4" aria-hidden="true" />
                    {{ t('game.endReview') }}
                </button>
                <button
                    type="button"
                    class="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-4 py-2.5 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('close')"
                >
                    {{ t('game.endBackToBoard') }}
                </button>
            </div>
        </div>
    </div>
</template>
