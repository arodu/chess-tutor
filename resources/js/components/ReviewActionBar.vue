<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { BookOpen, MessageCircle, Pause, Play, SkipForward, Star } from '@lucide/vue';

const props = defineProps({
    llmAvailable: { type: Boolean, default: true },
    bestActive: { type: Boolean, default: false },
    playing: { type: Boolean, default: false },
    keyPly: { type: Number, default: null },
});

const emit = defineEmits(['explain', 'best', 'techniques', 'next']);
const { t } = useI18n();

const nextLabel = computed(() => {
    if (props.playing) return t('gameAnalysis.pause');
    if (props.keyPly !== null) return t('gameAnalysis.continue');
    return t('game.reviewNext');
});
</script>

<template>
    <div class="grid grid-cols-[1fr_1fr_1fr_1.45fr] items-stretch gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-1">
        <button
            type="button"
            :disabled="!llmAvailable"
            class="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            @click="emit('explain')"
        >
            <MessageCircle class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ t('game.reviewExplain') }}</span>
        </button>
        <button
            type="button"
            class="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold transition"
            :class="
                bestActive
                    ? 'bg-sky-500/15 text-[var(--accent)] ring-1 ring-inset ring-sky-500/30'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-pressed="bestActive"
            @click="emit('best')"
        >
            <Star class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ t('game.reviewBest') }}</span>
        </button>
        <button
            type="button"
            :disabled="!llmAvailable"
            class="flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            @click="emit('techniques')"
        >
            <BookOpen class="h-4 w-4" aria-hidden="true" />
            <span class="truncate">{{ t('game.reviewTechniques') }}</span>
        </button>
        <button
            type="button"
            class="flex min-w-0 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-2 py-1.5 text-xs font-bold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
            @click="emit('next')"
        >
            <Pause v-if="playing" class="h-4 w-4 shrink-0" aria-hidden="true" />
            <SkipForward v-else-if="keyPly !== null" class="h-4 w-4 shrink-0" aria-hidden="true" />
            <Play v-else class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ nextLabel }}</span>
        </button>
    </div>
</template>
