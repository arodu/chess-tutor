<script setup>
import { onBeforeUnmount, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { ExternalLink, X } from '@lucide/vue';

const props = defineProps({
    open: { type: Boolean, default: false },
    title: { type: String, default: '' },
    rows: { type: Array, default: () => [] },
    url: { type: String, default: null },
    urlLabel: { type: String, default: '' },
});

const emit = defineEmits(['close']);
const { t } = useI18n();

function onKeydown(event) {
    if (event.key === 'Escape' && props.open) emit('close');
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
    <div
        v-if="open"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--overlay)] p-4 backdrop-blur-sm"
        @click.self="emit('close')"
    >
        <div
            class="max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            :aria-label="title"
        >
            <div class="flex items-start justify-between gap-2">
                <h2 class="text-base font-bold tracking-tight text-[var(--ink-strong)]">{{ title }}</h2>
                <button
                    type="button"
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)]"
                    :aria-label="t('common.close')"
                    :title="t('common.close')"
                    @click="emit('close')"
                >
                    <X class="h-4 w-4" aria-hidden="true" />
                </button>
            </div>

            <dl v-if="rows.length" class="mt-3 space-y-2 text-xs">
                <div
                    v-for="row in rows"
                    :key="row.label"
                    class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-[var(--line-soft)] pb-2 last:border-0 last:pb-0"
                >
                    <dt class="text-[var(--muted-2)]">{{ row.label }}</dt>
                    <dd class="min-w-0 break-words text-right font-medium text-[var(--ink-soft)]">
                        {{ row.value }}
                    </dd>
                </div>
            </dl>

            <a
                v-if="url"
                :href="url"
                target="_blank"
                rel="noopener noreferrer"
                class="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
            >
                {{ urlLabel || t('game.metadataViewSource') }}
                <ExternalLink class="h-3 w-3" aria-hidden="true" />
            </a>
        </div>
    </div>
</template>
