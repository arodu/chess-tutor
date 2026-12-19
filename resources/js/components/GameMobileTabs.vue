<script setup>
import { useI18n } from 'vue-i18n';
import { ChartNoAxesColumn, Gamepad2, List, MessageCircle } from '@lucide/vue';

defineProps({
    active: { type: String, default: null },
    canAnalyze: { type: Boolean, default: true },
});

const emit = defineEmits(['select']);
const { t } = useI18n();
</script>

<template>
    <div
        class="flex min-w-0 items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-1"
        role="group"
    >
        <button
            type="button"
            class="flex h-9 min-w-0 flex-1 items-center justify-center rounded-lg transition"
            :class="
                active === 'moves'
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-sm ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-label="t('game.moves')"
            :title="t('game.moves')"
            :aria-pressed="active === 'moves'"
            @click="emit('select', 'moves')"
        >
            <List class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
            v-if="canAnalyze"
            type="button"
            class="flex h-9 min-w-0 flex-1 items-center justify-center rounded-lg transition"
            :class="
                active === 'analysis'
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-sm ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-label="t('game.analysisTitle')"
            :title="t('game.analysisTitle')"
            :aria-pressed="active === 'analysis'"
            @click="emit('select', 'analysis')"
        >
            <ChartNoAxesColumn class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
            type="button"
            class="flex h-9 min-w-0 flex-1 items-center justify-center rounded-lg transition"
            :class="
                active === 'tutor'
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-sm ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-label="t('game.tutorTitle')"
            :title="t('game.tutorTitle')"
            :aria-pressed="active === 'tutor'"
            @click="emit('select', 'tutor')"
        >
            <MessageCircle class="h-4 w-4" aria-hidden="true" />
        </button>
        <button
            type="button"
            class="flex h-9 min-w-0 flex-1 items-center justify-center rounded-lg transition"
            :class="
                active === 'game'
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-sm ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-label="t('game.gameMenu')"
            :title="t('game.gameMenu')"
            :aria-pressed="active === 'game'"
            @click="emit('select', 'game')"
        >
            <Gamepad2 class="h-4 w-4" aria-hidden="true" />
        </button>
    </div>
</template>
