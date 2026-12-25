<script setup>
import { onBeforeUnmount, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { Star, Trophy, X } from '@lucide/vue';

const props = defineProps({
    open: { type: Boolean, default: false },
    title: { type: String, default: '' },
    reason: { type: String, default: '' },
    result: { type: String, default: '' },
    reviewAvailable: { type: Boolean, default: true },
});

const emit = defineEmits(['close', 'review']);
const { t } = useI18n();

function onKeydown(event) {
    if (event.key === 'Escape' && props.open) emit('close');
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
    <div
        v-show="open"
        class="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm sm:p-4"
        :aria-hidden="!open"
        @click.self="emit('close')"
    >
        <div
            class="max-h-[calc(100dvh-1.5rem)] w-full max-w-sm overflow-y-auto rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:max-w-md"
            role="dialog"
            aria-modal="true"
            :aria-label="title"
        >
            <div class="relative text-center">
                <button
                    type="button"
                    class="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)]"
                    :aria-label="t('common.close')"
                    :title="t('common.close')"
                    @click="emit('close')"
                >
                    <X class="h-4 w-4" aria-hidden="true" />
                </button>
                <span
                    class="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/10 text-[var(--warn)] ring-1 ring-inset ring-amber-500/25"
                    aria-hidden="true"
                >
                    <Trophy class="h-5 w-5" />
                </span>
                <h2 class="mt-3 text-xl font-bold tracking-tight text-[var(--ink-strong)]">
                    {{ title }}
                </h2>
                <p class="mt-1 text-sm text-[var(--muted)]">{{ reason }}</p>
                <span
                    v-if="result"
                    class="mt-2 inline-flex rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]"
                >
                    {{ result }}
                </span>
            </div>

            <div v-if="$slots.default" class="mt-4">
                <slot />
            </div>

            <div class="mt-5 space-y-2">
                <button
                    v-if="reviewAvailable"
                    type="button"
                    class="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
                    @click="emit('review')"
                >
                    <Star class="h-4 w-4" aria-hidden="true" />
                    {{ t('game.endReview') }}
                </button>
                <button
                    type="button"
                    class="flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-4 py-2.5 text-sm font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('close')"
                >
                    {{ t('game.endBackToBoard') }}
                </button>
            </div>
        </div>
    </div>
</template>
