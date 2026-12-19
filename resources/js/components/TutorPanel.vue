<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowRight, Send } from '@lucide/vue';
import {
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_STYLES,
    formatEval,
    localizedSan,
} from '../chessUtils';

defineProps({
    llmAvailable: { type: Boolean, default: true },
    feedbackEnabled: { type: Boolean, default: false },
    feed: { type: Array, default: () => [] },
    chatInput: { type: String, default: '' },
    chatLoading: { type: Boolean, default: false },
    activeFeedbackId: { type: String, default: null },
});

const emit = defineEmits([
    'toggle-feedback',
    'quick-ask',
    'send',
    'chat-input',
    'toggle-feedback-arrows',
]);
const { t, locale } = useI18n();
const feedEl = ref(null);

const quickQuestions = computed(() => [
    t('game.quickQuestion1'),
    t('game.quickQuestion2'),
    t('game.quickQuestion3'),
]);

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
    emit('quick-ask', question);
}

function send() {
    emit('send');
}

function toggleFeedbackArrows(item) {
    emit('toggle-feedback-arrows', item);
}

function scrollToBottom() {
    if (feedEl.value) {
        feedEl.value.scrollTop = feedEl.value.scrollHeight;
    }
}

defineExpose({ scrollToBottom });
</script>

<template>
    <div
        class="min-h-0 flex-1 flex-col rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl lg:min-h-[24rem]"
    >
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="hidden text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)] lg:block">
                {{ t('game.tutorTitle') }}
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

        <div
            v-if="!llmAvailable"
            class="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-sm text-[var(--warn)]"
        >
            <p class="font-semibold">{{ t('game.tutorNotConfiguredTitle') }}</p>
            <p class="mt-1 text-xs leading-relaxed">{{ t('game.tutorNotConfiguredBody') }}</p>
        </div>

        <template v-else>
            <div
                ref="feedEl"
                class="thin-scroll mt-3 flex max-h-[22rem] min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1 lg:max-h-none lg:min-h-[16rem]"
            >
                <div v-if="feed.length === 0" class="text-sm text-[var(--muted)]">
                    <p>{{ t('game.emptyChat') }}</p>
                    <div class="mt-3 flex flex-wrap gap-2">
                        <button
                            v-for="q in quickQuestions"
                            :key="q"
                            type="button"
                            class="rounded-full border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1 text-xs text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                            @click="askQuick(q)"
                        >
                            {{ q }}
                        </button>
                    </div>
                </div>

                <template v-for="item in feed" :key="item.id">
                    <div
                        v-if="item.kind === 'chat'"
                        class="flex"
                        :class="item.role === 'user' ? 'justify-end' : 'justify-start'"
                    >
                        <div
                            class="max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm"
                            :class="
                                item.role === 'user'
                                    ? 'rounded-br-sm bg-sky-600/80 text-white'
                                    : 'rounded-bl-sm bg-[var(--surface-2)] text-[var(--ink-soft)] ring-1 ring-[var(--line-soft)]'
                            "
                        >
                            {{ item.content }}
                            <span
                                v-if="item.role === 'assistant' && item.source === 'engine'"
                                class="mt-1 block text-[10px] text-[var(--muted-2)]"
                            >
                                {{ t('game.localEngineReply') }}
                            </span>
                        </div>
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

            <form class="mt-3 flex shrink-0 items-end gap-2" @submit.prevent="send">
                <textarea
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
        </template>
    </div>
</template>
