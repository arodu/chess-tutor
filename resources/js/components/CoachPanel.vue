<script setup>
import { nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowUpRight, Send } from '@lucide/vue';

const props = defineProps({
    llmAvailable: { type: Boolean, default: true },
    feed: { type: Array, default: () => [] },
    chatInput: { type: String, default: '' },
    chatLoading: { type: Boolean, default: false },
    moveIndexForFen: { type: Function, default: null },
});

const emit = defineEmits(['jump-to-fen', 'quick-ask', 'send', 'chat-input']);
const { t } = useI18n();
const feedEl = ref(null);
const chatInputEl = ref(null);
const pendingQuick = ref('');
const expandedMessageIds = ref([]);

watch(
    () => props.chatLoading,
    (loading) => {
        if (!loading) pendingQuick.value = '';
    },
);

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

function focusChat() {
    nextTick(() => {
        chatInputEl.value?.focus();
    });
}

defineExpose({ scrollToBottom, focusChat });
</script>

<template>
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div v-if="llmAvailable" class="thin-scroll -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
            <button
                v-for="question in ['quickQuestion1', 'quickQuestion2', 'quickQuestion4']"
                :key="question"
                type="button"
                :disabled="chatLoading"
                class="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60"
                :class="
                    pendingQuick === t(`game.${question}`)
                        ? 'border-sky-500/50 bg-sky-500/15 text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--surface-inset)] text-[var(--ink-soft)] hover:border-sky-500/40 hover:text-[var(--accent)]'
                "
                :aria-pressed="pendingQuick === t(`game.${question}`)"
                @click="askQuick(t(`game.${question}`))"
            >
                {{ t(`game.${question}`) }}
            </button>
        </div>

        <div
            ref="feedEl"
            class="thin-scroll mt-2.5 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain pr-1"
        >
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

            <div
                v-for="item in feed"
                :key="item.id"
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

            <div v-if="chatLoading" class="flex justify-start">
                <div
                    class="rounded-2xl rounded-bl-sm bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--ink-muted)] ring-1 ring-[var(--line-soft)]"
                >
                    <span class="inline-flex items-center gap-2">
                        <span
                            class="h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-transparent"
                        ></span>
                        {{ t('game.thinkingChat') }}
                    </span>
                </div>
            </div>
        </div>

        <form
            v-if="llmAvailable"
            class="mt-2 flex shrink-0 items-end gap-2 border-t border-[var(--line-soft)] pt-2 pb-[env(safe-area-inset-bottom)]"
            @submit.prevent="send"
        >
            <textarea
                ref="chatInputEl"
                :value="chatInput"
                rows="1"
                enterkeyhint="send"
                :placeholder="t('game.chatPlaceholder')"
                class="thin-scroll min-h-11 max-h-28 flex-1 resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2.5 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                @input="onChatInput"
                @keydown.enter.exact.prevent="send"
            ></textarea>
            <button
                type="submit"
                :disabled="chatLoading || !chatInput.trim()"
                class="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-500 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:px-4"
                :aria-label="t('game.send')"
                :title="t('game.send')"
            >
                <Send class="h-4 w-4" aria-hidden="true" />
                <span class="hidden sm:inline">{{ t('game.send') }}</span>
            </button>
        </form>
    </div>
</template>
