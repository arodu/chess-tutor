<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { MessageCircle, Pause, Play, SkipForward, Star } from '@lucide/vue';

const props = defineProps({
    bestActive: { type: Boolean, default: false },
    playing: { type: Boolean, default: false },
    keyPly: { type: Number, default: null },
    hasProgress: { type: Boolean, default: false },
});

const emit = defineEmits(['coach', 'best', 'next']);
const { t } = useI18n();

const nextLabel = computed(() => {
    if (props.playing) return t('gameAnalysis.pause');
    if (props.keyPly !== null || props.hasProgress) return t('gameAnalysis.continue');
    return t('game.reviewStart');
});
</script>

<template>
    <div class="flex items-center gap-1">
        <button
            type="button"
            class="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[10px] font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
            @click="emit('coach')"
        >
            <MessageCircle class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.coachTitle') }}</span>
        </button>
        <button
            type="button"
            class="inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[10px] font-semibold transition"
            :class="
                bestActive
                    ? 'bg-[var(--surface-2)] text-[var(--accent)] ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-pressed="bestActive"
            @click="emit('best')"
        >
            <Star class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.reviewBest') }}</span>
        </button>
        <button
            type="button"
            class="inline-flex min-w-0 flex-[1.25] items-center justify-center gap-1 rounded-full bg-sky-500 px-2 py-1.5 text-[10px] font-bold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
            @click="emit('next')"
        >
            <Pause v-if="playing" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <SkipForward v-else-if="keyPly !== null" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <Play v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ nextLabel }}</span>
        </button>
    </div>
</template>
