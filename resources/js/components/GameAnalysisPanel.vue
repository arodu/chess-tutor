<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { LoaderCircle, Sparkles } from '@lucide/vue';
import { api } from '../api';
import { CLASSIFICATION_STYLES } from '../chessUtils';

const props = defineProps({
    gameId: { type: [Number, String], required: true },
    movesCount: { type: Number, default: 0 },
    llmAvailable: { type: Boolean, default: false },
    whiteName: { type: String, default: '' },
    blackName: { type: String, default: '' },
});

const emit = defineEmits(['analysis-change', 'analyzing-change']);
const { t } = useI18n();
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
const whiteLabel = computed(() => props.whiteName || t('common.white'));
const blackLabel = computed(() => props.blackName || t('common.black'));

function classStyle(classification) {
    return CLASSIFICATION_STYLES[classification] || CLASSIFICATION_STYLES.good;
}

function accuracyText(value) {
    return value === null || value === undefined ? '—' : `${value}%`;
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
    <div class="min-w-0">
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
                <div class="flex flex-wrap items-center gap-2">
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

            <div v-else class="mt-2 space-y-2">
                <div class="overflow-hidden rounded-lg border border-[var(--line)]">
                    <table class="w-full text-xs">
                        <thead class="bg-[var(--surface-inset)] text-[10px] uppercase tracking-wide">
                            <tr>
                                <th
                                    scope="col"
                                    class="px-2 py-1.5 text-left font-semibold text-[var(--accent)]"
                                >
                                    {{ whiteLabel }}
                                </th>
                                <th scope="col" class="px-1 py-1.5 text-center font-semibold text-[var(--muted-2)]">
                                    &nbsp;
                                </th>
                                <th
                                    scope="col"
                                    class="px-2 py-1.5 text-right font-semibold text-[var(--violet)]"
                                >
                                    {{ blackLabel }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr class="border-t border-[var(--line-soft)]">
                                <td class="px-2 py-1.5 text-left font-bold tabular-nums text-[var(--ink-strong)]">
                                    {{ accuracyText(analysis.accuracy?.white) }}
                                </td>
                                <td class="px-1 py-1.5 text-center text-[10px] uppercase tracking-wide text-[var(--muted-2)]">
                                    {{ t('game.endAccuracy') }}
                                </td>
                                <td class="px-2 py-1.5 text-right font-bold tabular-nums text-[var(--ink-strong)]">
                                    {{ accuracyText(analysis.accuracy?.black) }}
                                </td>
                            </tr>
                            <tr
                                v-for="key in classificationKeys"
                                :key="key"
                                class="border-t border-[var(--line-soft)]"
                            >
                                <td class="px-2 py-1 text-left">
                                    <span
                                        class="inline-flex min-w-5 justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ring-1 ring-inset"
                                        :class="classStyle(key)"
                                    >
                                        {{ analysis.counts?.white?.[key] ?? 0 }}
                                    </span>
                                </td>
                                <td class="px-1 py-1 text-center text-[10px] text-[var(--muted)]">
                                    {{ t(`classifications.${key}`) }}
                                </td>
                                <td class="px-2 py-1 text-right">
                                    <span
                                        class="inline-flex min-w-5 justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ring-1 ring-inset"
                                        :class="classStyle(key)"
                                    >
                                        {{ analysis.counts?.black?.[key] ?? 0 }}
                                    </span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <div
                    v-if="analysis.summary"
                    class="whitespace-pre-line rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] px-2.5 py-2 text-xs leading-relaxed text-[var(--ink-soft)]"
                >
                    {{ analysis.summary }}
                </div>
            </div>
        </template>
    </div>
</template>
