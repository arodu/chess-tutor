<script setup>
import { useI18n } from 'vue-i18n';
import { Flag, Lightbulb, LoaderCircle, Menu, Undo2 } from '@lucide/vue';

defineProps({
    optionsActive: { type: Boolean, default: false },
    abortActive: { type: Boolean, default: false },
    abortDisabled: { type: Boolean, default: false },
    hintActive: { type: Boolean, default: false },
    hintDisabled: { type: Boolean, default: false },
    hintLoading: { type: Boolean, default: false },
    undoDisabled: { type: Boolean, default: false },
});

const emit = defineEmits(['options', 'abort', 'hint', 'undo']);
const { t } = useI18n();
</script>

<template>
    <div
        class="grid grid-cols-4 gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-1"
        role="menu"
        :aria-label="t('game.options')"
    >
        <button
            type="button"
            class="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition"
            :class="
                optionsActive
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-sm ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-pressed="optionsActive"
            @click="emit('options')"
        >
            <Menu class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ t('game.options') }}</span>
        </button>
        <button
            type="button"
            :disabled="abortDisabled"
            class="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35"
            :class="
                abortActive
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-sm ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-pressed="abortActive"
            @click="emit('abort')"
        >
            <Flag class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ t('game.abort') }}</span>
        </button>
        <button
            type="button"
            :disabled="hintDisabled || hintLoading"
            class="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35"
            :class="
                hintActive
                    ? 'bg-emerald-500/15 text-[var(--ok)] ring-1 ring-inset ring-emerald-500/30'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            @click="emit('hint')"
        >
            <LoaderCircle v-if="hintLoading" class="h-4 w-4 animate-spin" aria-hidden="true" />
            <Lightbulb v-else class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ t('game.hintShort') }}</span>
        </button>
        <button
            type="button"
            :disabled="undoDisabled"
            class="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            @click="emit('undo')"
        >
            <Undo2 class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ t('game.undo') }}</span>
        </button>
    </div>
</template>
