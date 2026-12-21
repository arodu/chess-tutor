<script setup>
import { useI18n } from 'vue-i18n';
import { localizedSan } from '../chessUtils';

defineProps({
    variations: { type: Array, default: () => [] },
    activeLineId: { type: String, default: 'main' },
    flat: { type: Boolean, default: false },
});

const emit = defineEmits(['switch-line']);
const { t, locale } = useI18n();

function formatSan(san) {
    return localizedSan(san, locale.value);
}
</script>

<template>
    <div
        v-if="variations.length || activeLineId !== 'main'"
        :class="
            flat
                ? 'pt-1'
                : 'rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3'
        "
    >
        <div class="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            {{ t('game.variations') }}
        </div>
        <div class="flex flex-wrap gap-2 text-xs">
            <button
                type="button"
                class="rounded-lg border px-2.5 py-1 font-medium transition"
                :class="
                    activeLineId === 'main'
                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)]'
                "
                @click="emit('switch-line', 'main')"
            >
                {{ t('game.mainLine') }}
            </button>
            <button
                v-for="(variation, index) in variations"
                :key="variation.id"
                type="button"
                class="rounded-lg border px-2.5 py-1 font-medium transition"
                :class="
                    activeLineId === variation.id
                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--accent)]'
                        : 'border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)]'
                "
                @click="emit('switch-line', variation.id)"
            >
                {{ t('game.variationName', { n: index + 1 }) }}:
                {{ formatSan(variation.moves?.[0]?.san) }}
                <span class="opacity-70">
                    ({{ t('game.variationFrom', { ply: variation.parentPly }) }})
                </span>
            </button>
        </div>
    </div>
</template>
