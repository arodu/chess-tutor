<script setup>
import { useI18n } from 'vue-i18n';
import {
    CANDIDATE_ARROW_COLORS,
    describeEval,
    formatEval,
    localizedSan,
} from '../chessUtils';

defineProps({
    analysis: { type: Object, default: null },
    analyzing: { type: Boolean, default: false },
    evalWhite: { type: Object, default: null },
    evalTurn: { type: String, default: 'w' },
    evalLabel: { type: String, default: '' },
    evalTextClass: { type: String, default: '' },
    candidateLines: { type: Array, default: () => [] },
    hasCandidateArrows: { type: Boolean, default: false },
    showCandidateArrows: { type: Boolean, default: false },
    isGameOver: { type: Boolean, default: false },
    banner: { type: String, default: null },
    turnLabel: { type: String, default: '' },
});

const emit = defineEmits(['toggle-arrows']);
const { t, locale } = useI18n();

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function evalText(evalValue) {
    return formatEval(evalValue, 'w');
}

function candidateColor(index) {
    return CANDIDATE_ARROW_COLORS[index] || '#94a3b8';
}
</script>

<template>
    <div class="rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-3">
        <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                {{ t('game.engineCardTitle') }}
            </span>
            <div class="flex items-center gap-2">
                <button
                    v-if="hasCandidateArrows"
                    type="button"
                    class="rounded-md border px-2 py-0.5 text-[10px] font-medium transition"
                    :class="
                        showCandidateArrows
                            ? 'border-sky-500/50 bg-sky-500/15 text-[var(--accent)]'
                            : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                    "
                    @click="emit('toggle-arrows')"
                >
                    {{ showCandidateArrows ? t('game.hideArrows') : t('game.showArrows') }}
                </button>
                <span class="text-[11px] text-[var(--muted-2)]">
                    {{
                        analyzing
                            ? t('game.analyzing')
                            : analysis
                              ? t('game.depth', { depth: analysis.depth })
                              : t('game.noAnalysis')
                    }}
                </span>
            </div>
        </div>

        <div v-if="analysis || analyzing" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <div class="text-2xl font-bold tabular-nums" :class="evalTextClass">{{ evalLabel }}</div>
            <div class="text-[11px] leading-snug text-[var(--muted)]">
                {{
                    evalWhite
                        ? describeEval(evalWhite, evalTurn, t) || t('game.evalFallback')
                        : t('game.noAnalysis')
                }}
                <span class="text-[var(--muted-2)]">· {{ t('game.turn') }} {{ turnLabel }}</span>
            </div>
        </div>

        <p
            v-if="!analysis && !analyzing && !candidateLines.length"
            class="mt-2 text-xs leading-relaxed text-[var(--muted)]"
        >
            {{ t('game.analysisEmpty') }}
        </p>

        <div v-if="candidateLines.length" class="mt-2 space-y-2">
            <div
                v-for="(line, index) in candidateLines"
                :key="line.multipv ?? index"
                class="flex items-start gap-2 rounded-lg bg-[var(--surface)] px-2.5 py-2 text-xs"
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
                        <span class="font-mono text-[10px] text-[var(--muted-2)]">
                            {{ line.described[0]?.san || formatSan(line.pv_san?.[0]) }}
                        </span>
                    </div>
                    <div class="mt-0.5 text-[11px] text-[var(--muted)]">
                        {{ describeEval(line.score_white, analysis?.turn, t) }}
                    </div>
                    <div
                        v-if="line.described.length > 1"
                        class="mt-1 font-mono text-[10px] leading-relaxed text-[var(--muted-2)]"
                    >
                        {{
                            line.described
                                .slice(1, 5)
                                .map((move) => formatSan(move.san))
                                .join(' ')
                        }}<span v-if="line.described.length > 5"> …</span>
                    </div>
                </div>
                <span
                    class="ml-auto shrink-0 rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--ink-muted)]"
                >
                    {{ evalText(line.score_white) }}
                </span>
            </div>
        </div>

        <div
            v-if="banner"
            class="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-[var(--warn)]"
        >
            {{ banner }}
        </div>
    </div>
</template>
