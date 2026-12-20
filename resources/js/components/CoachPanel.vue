<script setup>
import { nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowRight, ArrowUpRight, Lightbulb, LoaderCircle, Send, Sparkles } from '@lucide/vue';
import AnalysisPanel from './AnalysisPanel.vue';
import GameAnalysisPanel from './GameAnalysisPanel.vue';
import {
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_STYLES,
    formatEval,
    localizedSan,
} from '../chessUtils';

const props = defineProps({
    analysisPanelVisible: { type: Boolean, default: true },
    hintLoading: { type: Boolean, default: false },
    hintButtonLabel: { type: String, default: '' },
    moveIndexForFen: { type: Function, default: null },
    hint: { type: Object, default: null },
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
    turnLabel: { type: String, default: '' },
    canReviewGame: { type: Boolean, default: false },
    reviewMode: { type: Boolean, default: false },
    gameId: { type: [Number, String], default: null },
    movesCount: { type: Number, default: 0 },
    llmAvailable: { type: Boolean, default: true },
    feedbackEnabled: { type: Boolean, default: false },
    feed: { type: Array, default: () => [] },
    chatInput: { type: String, default: '' },
    chatLoading: { type: Boolean, default: false },
    activeFeedbackId: { type: String, default: null },
});

const emit = defineEmits([
    'toggle-card-arrows',
    'manual-analyze',
    'request-hint',
    'analysis-change',
    'analyzing-change',
    'jump-to-fen',
    'toggle-feedback',
    'quick-ask',
    'send',
    'chat-input',
    'toggle-feedback-arrows',
]);
const { t, locale } = useI18n();
const feedEl = ref(null);
const chatInputEl = ref(null);
const gameAnalysisPanelRef = ref(null);
const pendingQuick = ref('');
const expandedMessageIds = ref([]);

function setGameAnalysisRef(el) {
    gameAnalysisPanelRef.value = el || null;
}

watch(
    () => props.chatLoading,
    (loading) => {
        if (!loading) pendingQuick.value = '';
    },
);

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

function onChatInput(event) {
    emit('chat-input', event.target.value);
}

function askQuick(question) {
    if (props.chatLoading) return;
    pendingQuick.value = question;
    emit('quick-ask', question);
}

function send() {
    emit('send');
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

function isLongMessage(item) {
    return typeof item?.content === 'string' && item.content.length > 520;
}

function messageExpanded(item) {
    return expandedMessageIds.value.includes(item.id);
}

function messageText(item) {
    if (!isLongMessage(item) || messageExpanded(item)) return item.content;
    return `${item.content.slice(0, 520).trimEnd()}…`;
}

function toggleMessage(item) {
    expandedMessageIds.value = messageExpanded(item)
        ? expandedMessageIds.value.filter((id) => id !== item.id)
        : [...expandedMessageIds.value, item.id];
}

function scrollToBottom() {
    if (feedEl.value) {
        feedEl.value.scrollTop = feedEl.value.scrollHeight;
    }
}

async function ensureAnalysis() {
    if (gameAnalysisPanelRef.value?.ensureAnalysis) {
        await gameAnalysisPanelRef.value.ensureAnalysis();
    }
}

function focusChat() {
    nextTick(() => {
        chatInputEl.value?.focus();
    });
}

defineExpose({ scrollToBottom, ensureAnalysis, focusChat });
</script>

<template>
    <div
        class="min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 shadow-xl lg:h-[calc(100dvh-14rem)] lg:min-h-[24rem] lg:flex-none lg:p-4"
    >
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="hidden text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)] lg:block">
                {{ t('game.coachTitle') }}
            </h2>

            <label
                class="flex items-center gap-2 text-xs text-[var(--muted)]"
                :class="llmAvailable ? 'cursor-pointer select-none' : 'cursor-not-allowed opacity-60'"
                :title="llmAvailable ? undefined : t('game.tutorNotConfiguredTitle')"
            >
                <input
                    type="checkbox"
                    :checked="llmAvailable && feedbackEnabled"
                    :disabled="!llmAvailable"
                    class="accent-emerald-500 disabled:cursor-not-allowed"
                    @change="onToggleFeedback"
                />
                {{ t('game.explainMoves') }}
            </label>
        </div>

        <div class="mt-2 flex flex-wrap items-center gap-1.5">
            <button
                v-if="analysisPanelVisible"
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
            <button
                v-if="analysisPanelVisible"
                type="button"
                :disabled="hintLoading || isGameOver"
                class="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--ok)] transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                @click="emit('request-hint')"
            >
                <LoaderCircle v-if="hintLoading" class="h-3 w-3 animate-spin" aria-hidden="true" />
                <Lightbulb v-else class="h-3 w-3" aria-hidden="true" />
                {{ hintButtonLabel || t('game.hint') }}
            </button>
            <button
                v-if="llmAvailable && reviewMode"
                type="button"
                :disabled="chatLoading"
                class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60"
                :class="
                    pendingQuick === t('game.reviewExplainQuestion')
                        ? 'border-sky-500/50 bg-sky-500/15 text-[var(--accent)]'
                        : 'border-sky-500/30 bg-sky-500/10 text-[var(--accent)] hover:border-sky-500/50 hover:bg-sky-500/15'
                "
                :aria-pressed="pendingQuick === t('game.reviewExplainQuestion')"
                @click="askQuick(t('game.reviewExplainQuestion'))"
            >
                {{ t('game.reviewExplainChip') }}
            </button>
            <button
                v-if="llmAvailable"
                type="button"
                :disabled="chatLoading"
                class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60"
                :class="
                    pendingQuick === t('game.quickQuestion2')
                        ? 'border-sky-500/50 bg-sky-500/15 text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--surface-inset)] text-[var(--ink-soft)] hover:border-sky-500/40 hover:text-[var(--accent)]'
                "
                :aria-pressed="pendingQuick === t('game.quickQuestion2')"
                @click="askQuick(t('game.quickQuestion2'))"
            >
                {{ t('game.quickQuestion2') }}
            </button>
            <button
                v-if="llmAvailable"
                type="button"
                :disabled="chatLoading"
                class="rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60"
                :class="
                    pendingQuick === t('game.quickQuestion4')
                        ? 'border-sky-500/50 bg-sky-500/15 text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--surface-inset)] text-[var(--ink-soft)] hover:border-sky-500/40 hover:text-[var(--accent)]'
                "
                :aria-pressed="pendingQuick === t('game.quickQuestion4')"
                @click="askQuick(t('game.quickQuestion4'))"
            >
                {{ t('game.quickQuestion4') }}
            </button>
        </div>

        <div
            ref="feedEl"
            class="thin-scroll mt-2.5 flex max-h-[22rem] min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain pr-1 lg:max-h-none lg:min-h-[16rem]"
        >
            <div
                v-if="!analysisPanelVisible"
                class="rounded-xl border border-dashed border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-xs text-[var(--muted)]"
            >
                {{ t('game.analysisLocked') }}
            </div>

            <div
                v-if="!llmAvailable"
                class="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-sm text-[var(--warn)]"
            >
                <p class="font-semibold">{{ t('game.tutorNotConfiguredTitle') }}</p>
                <p class="mt-1 text-xs leading-relaxed">{{ t('game.tutorNotConfiguredBody') }}</p>
            </div>

            <div
                v-if="feed.length === 0 && llmAvailable"
                class="text-xs leading-relaxed text-[var(--muted)]"
            >
                {{ t('game.emptyChat') }}
            </div>

            <template v-for="item in feed" :key="item.id">
                    <div
                        v-if="item.kind === 'hint'"
                        class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3"
                    >
                        <div class="flex items-center justify-between gap-2">
                            <div class="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ok)]">
                                <Lightbulb class="h-3.5 w-3.5" aria-hidden="true" />
                                {{ t('game.hintLevel', { level: item.level }) }}
                            </div>
                            <button
                                v-if="itemMoveIndex(item) !== null"
                                type="button"
                                class="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--ok)] transition hover:bg-emerald-500/15"
                                :title="itemJumpLabel(itemMoveIndex(item))"
                                :aria-label="itemJumpLabel(itemMoveIndex(item))"
                                @click="emit('jump-to-fen', item.fen)"
                            >
                                <ArrowUpRight class="h-3 w-3" aria-hidden="true" />
                                {{ itemMoveNumber(itemMoveIndex(item)) }}
                            </button>
                        </div>
                        <p class="mt-1 text-sm leading-relaxed text-[var(--ok)]">{{ item.text }}</p>
                        <div v-if="item.move" class="mt-1.5 text-xs text-[var(--ok)]">
                            {{ t('game.suggestedMove') }}
                            <span class="font-semibold">{{ item.plain || item.move.san }}</span>
                            <span class="font-mono">({{ item.move.san }})</span>
                            · {{ t('game.arrowHint') }}
                        </div>
                        <div v-else-if="item.level === 2" class="mt-1.5 text-xs text-[var(--ok)]">
                            {{ t('game.amberHint') }}
                        </div>
                    </div>

                    <div v-else-if="item.kind === 'analysis'" class="space-y-1">
                        <AnalysisPanel
                            :analysis="item.analysis"
                            :analyzing="item.loading"
                            :eval-white="item.evalWhite"
                            :eval-turn="item.evalTurn"
                            :eval-label="item.evalLabel"
                            :eval-text-class="item.evalTextClass"
                            :candidate-lines="item.candidateLines"
                            :has-candidate-arrows="item.hasCandidateArrows"
                            :show-candidate-arrows="item.showArrows"
                            :banner="item.banner"
                            :turn-label="item.turnLabel"
                            @toggle-arrows="emit('toggle-card-arrows', item.id)"
                        />
                        <div v-if="itemMoveIndex(item) !== null" class="flex justify-end">
                            <button
                                type="button"
                                class="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--accent)] transition hover:bg-[var(--accent-soft)]"
                                :title="itemJumpLabel(itemMoveIndex(item))"
                                :aria-label="itemJumpLabel(itemMoveIndex(item))"
                                @click="emit('jump-to-fen', item.fen)"
                            >
                                <ArrowUpRight class="h-3 w-3" aria-hidden="true" />
                                {{ itemMoveNumber(itemMoveIndex(item)) }}
                            </button>
                        </div>
                    </div>

                    <div v-else-if="item.kind === 'review'" class="space-y-2">
                        <GameAnalysisPanel
                            :ref="setGameAnalysisRef"
                            :game-id="gameId"
                            :moves-count="movesCount"
                            :llm-available="llmAvailable"
                            @analysis-change="emit('analysis-change', $event)"
                            @analyzing-change="emit('analyzing-change', $event)"
                        />
                    </div>

                    <div
                        v-else-if="item.kind === 'chat'"
                        class="flex flex-col"
                        :class="item.role === 'user' ? 'items-end' : 'items-start'"
                    >
                        <div
                            class="max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm"
                            :class="
                                item.role === 'user'
                                    ? 'rounded-br-sm bg-sky-600/80 text-white'
                                    : 'rounded-bl-sm bg-[var(--surface-2)] text-[var(--ink-soft)] ring-1 ring-[var(--line-soft)]'
                            "
                        >
                            {{ messageText(item) }}
                            <button
                                v-if="isLongMessage(item)"
                                type="button"
                                class="mt-1 block text-[10px] font-semibold text-[var(--accent)] hover:underline"
                                @click="toggleMessage(item)"
                            >
                                {{ messageExpanded(item) ? t('game.showLess') : t('game.showMore') }}
                            </button>
                            <span
                                v-if="item.role === 'assistant' && item.source === 'engine'"
                                class="mt-1 block text-[10px] text-[var(--muted-2)]"
                            >
                                {{ t('game.localEngineReply') }}
                            </span>
                        </div>
                        <button
                            v-if="itemMoveIndex(item) !== null"
                            type="button"
                            class="mt-1 inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--accent)] transition hover:bg-[var(--accent-soft)]"
                            :title="itemJumpLabel(itemMoveIndex(item))"
                            :aria-label="itemJumpLabel(itemMoveIndex(item))"
                            @click="emit('jump-to-fen', item.fen)"
                        >
                            <ArrowUpRight class="h-3 w-3" aria-hidden="true" />
                            {{ itemMoveNumber(itemMoveIndex(item)) }}
                        </button>
                    </div>

                    <div
                        v-else-if="item.kind === 'feedback'"
                        class="rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-3 text-sm"
                    >
                        <div v-if="item.loading" class="flex items-center gap-2 text-[var(--muted)]">
                            <span class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"></span>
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
                                <span v-if="item.result.plain_best">— {{ item.result.plain_best }}</span>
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
                </template>

                <div v-if="chatLoading" class="flex justify-start">
                    <div
                        class="rounded-2xl rounded-bl-sm bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--ink-muted)] ring-1 ring-[var(--line-soft)]"
                    >
                        <span class="inline-flex items-center gap-2">
                            <span class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"></span>
                            {{ t('game.thinkingChat') }}
                        </span>
                    </div>
                </div>
        </div>

        <form v-if="llmAvailable" class="mt-3 flex shrink-0 items-end gap-2" @submit.prevent="send">
            <textarea
                ref="chatInputEl"
                :value="chatInput"
                rows="2"
                :placeholder="t('game.chatPlaceholder')"
                class="thin-scroll flex-1 resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                @input="onChatInput"
                @keydown.enter.exact.prevent="send"
            ></textarea>
            <button
                type="submit"
                :disabled="chatLoading || !chatInput.trim()"
                class="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                :aria-label="t('game.send')"
                :title="t('game.send')"
            >
                <Send class="h-4 w-4" aria-hidden="true" />
                <span class="hidden sm:inline">{{ t('game.send') }}</span>
            </button>
        </form>
    </div>
</template>
