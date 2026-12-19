<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { LoaderCircle, Sparkles } from '@lucide/vue';
import { api } from '../api';
import { CLASSIFICATION_STYLES, formatEval, localizedSan } from '../chessUtils';

const props = defineProps({
    gameId: { type: [Number, String], required: true },
    movesCount: { type: Number, default: 0 },
    llmAvailable: { type: Boolean, default: false },
});

const emit = defineEmits(['select-move', 'analysis-change', 'analyzing-change']);
const { t, locale } = useI18n();
const loadingCache = ref(true);
const analyzing = ref(false);
const analysis = ref(null);
const loadError = ref('');
const analyzeError = ref('');

const classificationKeys = [
    'best',
    'excellent',
    'good',
    'inaccuracy',
    'mistake',
    'blunder',
];

function classStyle(classification) {
    return CLASSIFICATION_STYLES[classification] || CLASSIFICATION_STYLES.good;
}

function countEntries(counts) {
    return classificationKeys
        .filter((key) => (counts?.[key] || 0) > 0)
        .map((key) => ({
            key,
            label: t(`classifications.${key}`),
            count: counts[key],
            classes: classStyle(key),
        }));
}

function accuracyText(value) {
    return value === null || value === undefined ? '—' : `${value}%`;
}

function formatMomentEval(value) {
    return value ? formatEval(value, 'w') : '—';
}

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function matchesCurrentGame(candidate) {
    return (
        candidate &&
        (!props.movesCount || Number(candidate.move_count) === Number(props.movesCount))
    );
}

let loadCachePromise = null;

async function loadCached() {
    loadingCache.value = true;
    loadError.value = '';
    analyzeError.value = '';
    try {
        const res = await api.getGameAnalysis(props.gameId);
        if (analyzing.value) return;
        const candidate = res?.analysis ?? null;
        analysis.value = matchesCurrentGame(candidate) ? candidate : null;
        emit('analysis-change', analysis.value);
    } catch (e) {
        analysis.value = null;
        emit('analysis-change', null);
        loadError.value = t('gameAnalysis.loadError', { message: e.message });
    } finally {
        loadingCache.value = false;
    }
}

function loadCachedTracked() {
    loadCachePromise = loadCached();
    loadCachePromise.finally(() => {
        loadCachePromise = null;
    });
    return loadCachePromise;
}

async function ensureAnalysis() {
    if (loadCachePromise) await loadCachePromise;
    if (analysis.value && matchesCurrentGame(analysis.value)) return;
    await runAnalysis();
}

async function runAnalysis() {
    if (analyzing.value) return;
    analyzing.value = true;
    analyzeError.value = '';
    try {
        let res = await api.analyzeGame(props.gameId);
        let candidate = res?.analysis ?? null;
        if (candidate && props.movesCount && Number(candidate.move_count) !== Number(props.movesCount)) {
            await new Promise((resolve) => setTimeout(resolve, 400));
            res = await api.analyzeGame(props.gameId);
            candidate = res?.analysis ?? null;
        }
        if (!matchesCurrentGame(candidate)) {
            throw new Error(t('gameAnalysis.stale'));
        }
        analysis.value = candidate;
        emit('analysis-change', candidate);
    } catch (e) {
        analyzeError.value = t('gameAnalysis.error', { message: e.message });
    } finally {
        analyzing.value = false;
    }
}

defineExpose({ runAnalysis, ensureAnalysis });

onMounted(loadCachedTracked);
onBeforeUnmount(() => emit('analysis-change', null));
watch(analyzing, (value) => emit('analyzing-change', value));
watch(
    () => props.gameId,
    () => {
        analysis.value = null;
        emit('analysis-change', null);
        loadCachedTracked();
    },
);
watch(
    () => props.movesCount,
    () => {
        if (analysis.value && !matchesCurrentGame(analysis.value)) {
            analysis.value = null;
            emit('analysis-change', null);
        }
    },
);
</script>

<template>
    <div class="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {{ t('gameAnalysis.title') }}
            </h2>
            <span v-if="analysis" class="text-[11px] text-[var(--muted-2)]">
                {{ t('gameAnalysis.movesCount', { count: analysis.move_count }) }}
            </span>
        </div>

        <div v-if="loadingCache" class="mt-2 flex items-center gap-2 text-xs text-[var(--muted)]">
            <LoaderCircle class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {{ t('gameAnalysis.loadingCached') }}
        </div>

        <template v-else>
            <div
                v-if="loadError"
                class="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-[var(--danger)]"
            >
                {{ loadError }}
            </div>

            <div v-if="!analysis" class="mt-2">
                <p class="text-xs leading-relaxed text-[var(--muted)]">
                    {{ t('gameAnalysis.intro') }}
                </p>
                <p v-if="!llmAvailable" class="mt-1 text-[11px] leading-snug text-[var(--muted-2)]">
                    {{ t('gameAnalysis.noLlm') }}
                </p>
                <div class="mt-3 flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        :disabled="analyzing"
                        class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                        @click="runAnalysis"
                    >
                        <LoaderCircle v-if="analyzing" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <Sparkles v-else class="h-3.5 w-3.5" aria-hidden="true" />
                        {{
                            analyzing
                                ? t('gameAnalysis.analyzing')
                                : t('gameAnalysis.analyzeButton')
                        }}
                    </button>
                    <span v-if="analyzing" class="text-[11px] text-[var(--muted-2)]">
                        {{ t('gameAnalysis.analyzingHint') }}
                    </span>
                </div>
                <p v-if="analyzeError" class="mt-2 text-xs text-[var(--danger)]">
                    {{ analyzeError }}
                </p>
            </div>

            <div v-else class="mt-3 space-y-3">
                <div
                    v-if="analysis.summary"
                    class="whitespace-pre-line rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm leading-relaxed text-[var(--ink)]"
                >
                    {{ analysis.summary }}
                </div>
                <p v-else class="text-[11px] text-[var(--muted-2)]">
                    {{ t('gameAnalysis.summaryUnavailable') }}
                </p>

                <div class="grid gap-2 sm:grid-cols-2">
                    <div
                        v-for="side in ['white', 'black']"
                        :key="side"
                        class="rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2"
                    >
                        <div class="flex items-center justify-between gap-2">
                            <span
                                class="text-[11px] font-semibold uppercase tracking-wide"
                                :class="side === 'white' ? 'text-[var(--accent)]' : 'text-[var(--violet)]'"
                            >
                                {{ side === 'white' ? t('common.white') : t('common.black') }}
                            </span>
                            <span class="text-sm font-bold tabular-nums text-[var(--ink-strong)]">
                                {{ accuracyText(analysis.accuracy?.[side]) }}
                            </span>
                        </div>
                        <div class="mt-2 flex flex-wrap gap-1">
                            <span
                                v-for="entry in countEntries(analysis.counts?.[side])"
                                :key="entry.key"
                                class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset"
                                :class="entry.classes"
                            >
                                {{ entry.label }} {{ entry.count }}
                            </span>
                        </div>
                    </div>
                </div>

                <div v-if="analysis.key_moments?.length">
                    <h3 class="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                        {{ t('gameAnalysis.keyMoments') }}
                    </h3>
                    <div class="mt-1 space-y-1">
                        <button
                            v-for="moment in analysis.key_moments"
                            :key="moment.ply"
                            type="button"
                            class="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1.5 text-left transition hover:bg-[var(--surface-hover)]"
                            @click="emit('select-move', moment.ply)"
                        >
                            <span class="flex min-w-0 flex-wrap items-center gap-2">
                                <span class="font-mono text-[11px] text-[var(--muted-2)]">
                                    {{ moment.color === 'b' ? `${moment.move_number}...` : `${moment.move_number}.` }}
                                </span>
                                <span class="font-mono text-xs font-semibold text-[var(--ink-strong)]">
                                    {{ formatSan(moment.san) }}
                                </span>
                                <span
                                    class="rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset"
                                    :class="classStyle(moment.classification)"
                                >
                                    {{ t(`classifications.${moment.classification}`) }}
                                </span>
                            </span>
                            <span class="text-[11px] tabular-nums text-[var(--muted)]">
                                {{ formatMomentEval(moment.eval_before_white) }}
                                →
                                {{ formatMomentEval(moment.eval_after_white) }}
                            </span>
                        </button>
                    </div>
                </div>
                <p v-else class="text-xs text-[var(--muted)]">
                    {{ t('gameAnalysis.noKeyMoments') }}
                </p>
            </div>
        </template>
    </div>
</template>
