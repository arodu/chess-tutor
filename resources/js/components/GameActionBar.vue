<script setup>
import { useI18n } from 'vue-i18n';
import { BookOpen, Flag, Lightbulb, LoaderCircle, Menu, Undo2 } from '@lucide/vue';

defineProps({
    optionsActive: { type: Boolean, default: false },
    showReview: { type: Boolean, default: false },
    abortActive: { type: Boolean, default: false },
    abortDisabled: { type: Boolean, default: false },
    hintActive: { type: Boolean, default: false },
    hintDisabled: { type: Boolean, default: false },
    hintLoading: { type: Boolean, default: false },
    undoDisabled: { type: Boolean, default: false },
});

const emit = defineEmits(['options', 'abort', 'review', 'hint', 'undo']);
const { t } = useI18n();
</script>

<template>
    <div class="flex items-center gap-1" role="group" :aria-label="t('game.options')">
        <button
            v-if="showReview"
            type="button"
            class="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full bg-sky-500/10 px-1.5 py-1.5 text-[10px] font-semibold text-[var(--accent)] ring-1 ring-inset ring-sky-500/25 transition hover:bg-sky-500/20"
            @click="emit('review')"
        >
            <BookOpen class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.reviewShort') }}</span>
        </button>
        <button
            v-else
            type="button"
            :disabled="abortDisabled"
            class="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35"
            :class="
                abortActive
                    ? 'bg-[var(--surface-2)] text-[var(--ink-strong)] ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-pressed="abortActive"
            @click="emit('abort')"
        >
            <Flag class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.abort') }}</span>
        </button>
        <button
            type="button"
            :disabled="hintDisabled || hintLoading"
            class="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35"
            :class="
                hintActive
                    ? 'bg-emerald-500/15 text-[var(--ok)] ring-1 ring-inset ring-emerald-500/30'
                    : 'bg-emerald-500/10 text-[var(--ok)] ring-1 ring-inset ring-emerald-500/20 hover:bg-emerald-500/20'
            "
            @click="emit('hint')"
        >
            <LoaderCircle v-if="hintLoading" class="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            <Lightbulb v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.hintShort') }}</span>
        </button>
        <button
            type="button"
            :disabled="undoDisabled"
            class="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[10px] font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            @click="emit('undo')"
        >
            <Undo2 class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.undo') }}</span>
        </button>
        <button
            type="button"
            class="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[10px] font-semibold transition"
            :class="
                optionsActive
                    ? 'bg-[var(--surface-2)] text-[var(--ink-strong)] ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-pressed="optionsActive"
            @click="emit('options')"
        >
            <Menu class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.options') }}</span>
        </button>
    </div>
</template>
