<script setup>
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Lightbulb, Sparkles } from '@lucide/vue';
import {
    CANDIDATE_ARROW_COLORS,
    describeEval,
    formatEval,
    localizedSan,
} from '../chessUtils';

const props = defineProps({
    analysis: { type: Object, default: null },
    analyzing: { type: Boolean, default: false },
    evalWhite: { type: Object, default: null },
    evalTurn: { type: String, default: 'w' },
    evalLabel: { type: String, default: '' },
    evalTextClass: { type: String, default: '' },
    candidateLines: { type: Array, default: () => [] },
    hasCandidateArrows: { type: Boolean, default: false },
    showCandidateArrows: { type: Boolean, default: false },
    hint: { type: Object, default: null },
    hintLoading: { type: Boolean, default: false },
    hintButtonLabel: { type: String, default: '' },
    isGameOver: { type: Boolean, default: false },
    banner: { type: String, default: null },
    turnLabel: { type: String, default: '' },
});

const emit = defineEmits(['toggle-arrows', 'manual-analyze', 'request-hint']);
const { t, locale } = useI18n();
const showNotation = ref(false);
const expandedLines = ref([]);

watch(
    () => props.analysis,
    () => {
        expandedLines.value = [];
    },
);

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function evalText(evalValue) {
    return formatEval(evalValue, 'w');
}

function candidateColor(index) {
    return CANDIDATE_ARROW_COLORS[index] || '#94a3b8';
}

function toggleLine(index) {
    if (expandedLines.value.includes(index)) {
        expandedLines.value = expandedLines.value.filter((i) => i !== index);
    } else {
        expandedLines.value = [...expandedLines.value, index];
    }
}
</script>

<template>
    <div class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl">
        <div class="flex items-center justify-between gap-2">
            <h2 class="hidden text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)] lg:block">
                {{ t('game.analysisTitle') }}
            </h2>
            <span class="ml-auto text-[11px] text-[var(--muted)]">
                {{
                    analyzing
                        ? t('game.analyzing')
                        : analysis
                          ? t('game.depth', { depth: analysis.depth })
                          : t('game.noAnalysis')
                }}
            </span>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <div class="text-2xl font-bold tabular-nums" :class="evalTextClass">{{ evalLabel }}</div>
            <div class="text-[11px] leading-snug text-[var(--muted)]">
                {{
                    evalWhite
                        ? describeEval(evalWhite, evalTurn, t) || t('game.evalFallback')
                        : t('game.noAnalysis')
                }}<br />
                {{ t('game.turn') }} {{ turnLabel }}
            </div>
            <div class="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                <button
                    type="button"
                    :disabled="!hasCandidateArrows"
                    :title="t('game.showArrows')"
                    class="rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40"
                    :class="
                        showCandidateArrows
                            ? 'border-sky-500/50 bg-sky-500/15 text-[var(--accent)]'
                            : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                    "
                    @click="emit('toggle-arrows')"
                >
                    {{ showCandidateArrows ? t('game.hideArrows') : t('game.showArrows') }}
                </button>
                <button
                    type="button"
                    :disabled="analyzing"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                    @click="emit('manual-analyze')"
                >
                    <Sparkles class="h-3.5 w-3.5" aria-hidden="true" />
                    {{
                        analyzing
                            ? t('game.analyzing')
                            : analysis
                              ? t('game.analysisAgain')
                              : t('game.analyzePosition')
                    }}
                </button>
            </div>
        </div>

        <p
            v-if="!analysis && !analyzing"
            class="mt-3 rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-xs text-[var(--muted)]"
        >
            {{ t('game.analysisEmpty') }}
        </p>

        <div
            v-if="candidateLines.length"
            class="mt-3 space-y-2 rounded-lg bg-[var(--surface-inset)] px-3 py-2 text-xs"
        >
            <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-2)]">
                    {{ t('game.bestMoves', { count: candidateLines.length }) }}
                </span>
                <button
                    type="button"
                    class="text-[10px] text-[var(--muted)] underline decoration-dotted underline-offset-2 transition hover:text-[var(--ink)]"
                    @click="showNotation = !showNotation"
                >
                    {{ showNotation ? t('game.hideNotation') : t('game.showNotation') }}
                </button>
            </div>
            <div
                v-for="(line, index) in candidateLines"
                :key="line.multipv ?? index"
                class="flex items-start gap-2"
            >
                <span
                    class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none text-[var(--ink-strong)]"
                    :style="{ backgroundColor: candidateColor(index) }"
                >
                    {{ index + 1 }}
                </span>
                <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-baseline gap-x-1.5">
                        <span class="font-semibold text-[var(--ink-soft)]">
                            {{ line.described[0]?.plain || formatSan(line.pv_san?.[0]) }}
                        </span>
                        <span v-if="showNotation" class="font-mono text-[10px] text-[var(--muted-2)]">
                            {{ line.described[0]?.san || formatSan(line.pv_san?.[0]) }}
                        </span>
                    </div>
                    <div class="mt-0.5 text-[11px] text-[var(--muted)]">
                        {{ describeEval(line.score_white, analysis?.turn, t) }}
                    </div>
                    <template v-if="line.described.length > 1">
                        <button
                            type="button"
                            class="mt-1 text-[11px] text-[var(--accent)] transition hover:text-[var(--accent)]"
                            @click="toggleLine(index)"
                        >
                            {{
                                expandedLines.includes(index)
                                    ? t('game.hideContinuation')
                                    : t('game.showContinuation')
                            }}
                        </button>
                        <div
                            v-if="expandedLines.includes(index)"
                            class="mt-1 space-y-0.5 text-[11px] text-[var(--muted)]"
                        >
                            <div v-for="(move, j) in line.described.slice(1)" :key="j">
                                · {{ move.plain }}
                                <span v-if="showNotation" class="font-mono text-[var(--muted-2)]">
                                    {{ move.san }}
                                </span>
                            </div>
                        </div>
                    </template>
                </div>
                <span
                    class="ml-auto shrink-0 rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--ink-muted)]"
                >
                    {{ evalText(line.score_white) }}
                </span>
            </div>
        </div>

        <div class="mt-3 flex items-center gap-2">
            <button
                type="button"
                :disabled="hintLoading || isGameOver"
                class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-[var(--ok)] ring-1 ring-inset ring-emerald-500/30 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                @click="emit('request-hint')"
            >
                <Lightbulb class="h-4 w-4" aria-hidden="true" />
                {{ hintButtonLabel }}
            </button>
            <span v-if="hint" class="text-xs text-[var(--muted)]">
                {{ t('game.hintLevel', { level: hint.level }) }}
            </span>
        </div>

        <div
            v-if="hint"
            class="mt-3 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-sm leading-relaxed text-[var(--ok)]"
        >
            {{ hint.text }}
            <div v-if="hint.move" class="mt-1 text-xs text-[var(--ok)]">
                {{ t('game.suggestedMove') }}
                <span class="font-semibold">{{ hint.plain || formatSan(hint.move.san) }}</span>
                <span class="font-mono">({{ formatSan(hint.move.san) }})</span>
                · {{ t('game.arrowHint') }}
            </div>
            <div v-else-if="hint.level === 2" class="mt-1 text-xs text-[var(--ok)]">
                {{ t('game.amberHint') }}
            </div>
        </div>

        <div
            v-if="banner"
            class="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-[var(--warn)]"
        >
            {{ banner }}
        </div>
    </div>
</template>
