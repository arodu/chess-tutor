<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowRight, ArrowUpRight, Lightbulb, LoaderCircle, Sparkles } from '@lucide/vue';
import AnalysisPanel from './AnalysisPanel.vue';
import {
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_STYLES,
    formatEval,
    localizedSan,
} from '../chessUtils';

const props = defineProps({
    analysisPanelVisible: { type: Boolean, default: true },
    analysis: { type: Object, default: null },
    analyzing: { type: Boolean, default: false },
    evalWhite: { type: Object, default: null },
    evalTurn: { type: String, default: 'w' },
    evalLabel: { type: String, default: '' },
    evalTextClass: { type: String, default: '' },
    candidateLines: { type: Array, default: () => [] },
    hasCandidateArrows: { type: Boolean, default: false },
    showCandidateArrows: { type: Boolean, default: false },
    turnLabel: { type: String, default: '' },
    hint: { type: Object, default: null },
    hintLoading: { type: Boolean, default: false },
    hintButtonLabel: { type: String, default: '' },
    isGameOver: { type: Boolean, default: false },
    llmAvailable: { type: Boolean, default: true },
    feedbackEnabled: { type: Boolean, default: false },
    feedbackFeed: { type: Array, default: () => [] },
    activeFeedbackId: { type: [String, Number], default: null },
    moveIndexForFen: { type: Function, default: null },
    skipHint: { type: Boolean, default: false },
});

const emit = defineEmits([
    'manual-analyze',
    'request-hint',
    'toggle-arrows',
    'jump-to-fen',
    'toggle-feedback',
    'toggle-feedback-arrows',
    'update:skipHint',
]);

const { t, locale } = useI18n();

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function localizedLine(list) {
    return (list || []).map((san) => formatSan(san)).join(' ');
}

function classStyle(classification) {
    return (CLASSIFICATION_STYLES[classification] || CLASSIFICATION_STYLES.good).classes;
}

function classificationLabel(classification) {
    return t(`classifications.${classification}`);
}

function evalText(evalValue) {
    return formatEval(evalValue, 'w');
}

function classArrowColor(classification) {
    return CLASSIFICATION_ARROW_COLORS[classification] || '#f59e0b';
}

function onToggleFeedback(event) {
    emit('toggle-feedback', event.target.checked);
}

function onToggleSkipHint(event) {
    emit('update:skipHint', event.target.checked);
}

function toggleFeedbackArrows(item) {
    emit('toggle-feedback-arrows', item);
}

function itemMoveIndex(item) {
    if (!item?.fen || typeof props.moveIndexForFen !== 'function') return null;
    const index = props.moveIndexForFen(item.fen);
    return index === null || index === undefined ? null : index;
}

function itemMoveNumber(index) {
    return index === 0 ? 0 : Math.ceil(index / 2);
}

function itemJumpLabel(index) {
    return index === 0
        ? t('game.goToChatStart')
        : t('game.goToChatMove', { move: Math.ceil(index / 2) });
}

const hintMoveIndex = computed(() => itemMoveIndex(props.hint));
</script>

<template>
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
            class="thin-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain pr-1"
        >
            <div
                v-if="!analysisPanelVisible"
                class="rounded-xl border border-dashed border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-xs text-[var(--muted)]"
            >
                {{ t('game.analysisLocked') }}
            </div>

            <template v-else>
                <div class="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        :disabled="hintLoading"
                        class="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-[var(--ok)] transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                        @click="emit('request-hint')"
                    >
                        <LoaderCircle
                            v-if="hintLoading"
                            class="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                        />
                        <Lightbulb v-else class="h-3.5 w-3.5" aria-hidden="true" />
                        {{ hintButtonLabel || t('game.hint') }}
                    </button>
                </div>
                <label class="flex min-h-11 cursor-pointer select-none items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-xs font-medium text-[var(--muted)]">
                    <span>{{ t('game.skipHint') }}</span>
                    <input
                        type="checkbox"
                        :checked="skipHint"
                        class="h-5 w-5 shrink-0 accent-emerald-500"
                        @change="onToggleSkipHint"
                    />
                </label>

                <template v-if="!skipHint">
                    <div
                        v-if="hint"
                        class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3"
                    >
                        <div class="flex items-center justify-between gap-2">
                            <div
                                class="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ok)]"
                            >
                                <Lightbulb class="h-3.5 w-3.5" aria-hidden="true" />
                                {{ t('game.hintLevel', { level: hint.level }) }}
                            </div>
                            <button
                                v-if="hintMoveIndex !== null"
                                type="button"
                                class="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--ok)] transition hover:bg-emerald-500/15"
                                :title="itemJumpLabel(hintMoveIndex)"
                                :aria-label="itemJumpLabel(hintMoveIndex)"
                                @click="emit('jump-to-fen', hint.fen)"
                            >
                                <ArrowUpRight class="h-3 w-3" aria-hidden="true" />
                                {{ itemMoveNumber(hintMoveIndex) }}
                            </button>
                        </div>
                        <p class="mt-1 text-sm leading-relaxed text-[var(--ok)]">{{ hint.text }}</p>
                        <div v-if="hint.move" class="mt-1.5 text-xs text-[var(--ok)]">
                            {{ t('game.suggestedMove') }}
                            <span class="font-semibold">{{ hint.plain || hint.move.san }}</span>
                            <span class="font-mono">({{ hint.move.san }})</span>
                            · {{ t('game.arrowHint') }}
                        </div>
                        <div v-else-if="hint.level === 2" class="mt-1.5 text-xs text-[var(--ok)]">
                            {{ t('game.amberHint') }}
                        </div>
                    </div>
                    <p v-else class="text-xs leading-relaxed text-[var(--muted)]">
                        {{ t('game.hintEmpty') }}
                    </p>
                </template>

                <div class="border-t border-[var(--line-soft)] pt-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h3 class="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                            {{ t('game.analysisPositionMode') }}
                        </h3>
                        <button
                            type="button"
                            :disabled="analyzing"
                            class="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface-inset)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-soft)] transition hover:border-sky-500/40 hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
                            @click="emit('manual-analyze')"
                        >
                            <Sparkles class="h-3 w-3" aria-hidden="true" />
                            {{
                                analyzing
                                    ? t('game.analyzing')
                                    : analysis
                                      ? t('game.analysisAgain')
                                      : t('game.analyzePosition')
                            }}
                        </button>
                    </div>

                    <AnalysisPanel
                        class="mt-2"
                        :analysis="analysis"
                        :analyzing="analyzing"
                        :eval-white="evalWhite"
                        :eval-turn="evalTurn"
                        :eval-label="evalLabel"
                        :eval-text-class="evalTextClass"
                        :candidate-lines="candidateLines"
                        :has-candidate-arrows="hasCandidateArrows"
                        :show-candidate-arrows="showCandidateArrows"
                        :is-game-over="isGameOver"
                        :turn-label="turnLabel"
                        @toggle-arrows="emit('toggle-arrows')"
                    />

                    <div class="mt-2.5 space-y-2">
                        <label
                            v-if="llmAvailable"
                            class="flex min-h-11 cursor-pointer select-none items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-xs font-medium text-[var(--muted)]"
                        >
                            <span>{{ t('game.explainMoves') }}</span>
                            <input
                                type="checkbox"
                                :checked="feedbackEnabled"
                                class="h-5 w-5 shrink-0 accent-emerald-500"
                                @change="onToggleFeedback"
                            />
                        </label>

                        <div
                            v-for="item in feedbackFeed"
                            :key="item.id"
                            class="rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-3 text-sm"
                        >
                            <div v-if="item.loading" class="flex items-center gap-2 text-[var(--muted)]">
                                <span
                                    class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"
                                ></span>
                                {{ t('game.evaluating', { san: item.san }) }}
                            </div>
                            <div v-else-if="item.error" class="text-xs text-[var(--warn)]">
                                {{ t('game.evalFailed', { san: item.san, error: item.error }) }}
                            </div>
                            <div v-else-if="item.result">
                                <div class="flex flex-wrap items-center gap-2">
                                    <span class="text-sm font-semibold text-[var(--ink-strong)]">
                                        {{ formatSan(item.result.played?.san) }}
                                    </span>
                                    <span
                                        class="rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset"
                                        :class="classStyle(item.result.classification)"
                                    >
                                        {{ classificationLabel(item.result.classification) }}
                                    </span>
                                    <span
                                        class="ml-auto inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--muted)]"
                                    >
                                        {{ evalText(item.result.eval_before_white) }}
                                        <ArrowRight class="h-3 w-3" aria-hidden="true" />
                                        {{ evalText(item.result.eval_after_white) }}
                                    </span>
                                </div>
                                <div
                                    v-if="item.result.plain_played"
                                    class="mt-1 text-[11px] text-[var(--muted)]"
                                >
                                    {{ item.result.plain_played }}
                                </div>
                                <p class="mt-2 leading-relaxed text-[var(--ink)]">
                                    {{ item.result.explanation }}
                                </p>
                                <p
                                    v-if="
                                        item.result.best_move &&
                                        item.result.classification !== 'best' &&
                                        item.result.classification !== 'excellent'
                                    "
                                    class="mt-1.5 text-xs text-[var(--muted)]"
                                >
                                    {{ t('game.bestMove') }}
                                    <span class="font-semibold text-[var(--ink)]">
                                        {{ formatSan(item.result.best_move.san) }}
                                    </span>
                                    <span v-if="item.result.plain_best">
                                        — {{ item.result.plain_best }}
                                    </span>
                                    <span v-if="item.result.best_line_san?.length">
                                        · {{
                                            t('game.line', {
                                                line: localizedLine(item.result.best_line_san.slice(0, 5)),
                                            })
                                        }}
                                    </span>
                                </p>
                                <div class="mt-2 flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        class="rounded-md border border-[var(--line)] bg-[var(--surface-soft)] px-2 py-1 text-[11px] font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                                        @click="toggleFeedbackArrows(item)"
                                    >
                                        {{
                                            activeFeedbackId === item.id
                                                ? t('game.hideFeedbackArrows')
                                                : t('game.showFeedbackArrows')
                                        }}
                                    </button>
                                    <span
                                        v-if="activeFeedbackId === item.id"
                                        class="inline-flex flex-wrap items-center gap-3 text-[10px] text-[var(--muted)]"
                                    >
                                        <span class="inline-flex items-center gap-1">
                                            <span
                                                class="h-2 w-2 rounded-full"
                                                :style="{
                                                    backgroundColor: classArrowColor(
                                                        item.result.classification,
                                                    ),
                                                }"
                                            ></span>
                                            {{ t('game.legendYourMove') }}
                                        </span>
                                        <span
                                            v-if="
                                                item.result.best_move &&
                                                item.result.best_move.uci !== item.result.played.uci
                                            "
                                            class="inline-flex items-center gap-1"
                                        >
                                            <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
                                            {{ t('game.legendBestMove') }}
                                        </span>
                                    </span>
                                </div>
                                <span
                                    v-if="item.result.source === 'engine'"
                                    class="mt-1 block text-[10px] text-[var(--muted-2)]"
                                >
                                    {{ t('game.localEngineExplanation') }}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </template>
        </div>
    </div>
</template>
