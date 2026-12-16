<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { ChessPawn, ChevronDown, FileCode, FileText, ImageUp, Plus } from '@lucide/vue';

defineProps({
    label: { type: String, required: true },
});

const router = useRouter();
const { t } = useI18n();
const open = ref(false);
const rootEl = ref(null);

function close() {
    open.value = false;
}

function toggle() {
    open.value = !open.value;
}

function onClickOutside(event) {
    if (!open.value) return;
    if (rootEl.value && !rootEl.value.contains(event.target)) close();
}

function onKeydown(event) {
    if (event.key === 'Escape' && open.value) close();
}

onMounted(() => {
    document.addEventListener('click', onClickOutside);
    document.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
    document.removeEventListener('click', onClickOutside);
    document.removeEventListener('keydown', onKeydown);
});

function startFrom(source) {
    close();
    router.push({
        name: 'new-game',
        query: source === 'initial' ? {} : { source },
    });
}
</script>

<template>
    <div ref="rootEl" class="relative inline-flex">
        <RouterLink
            to="/games/new"
            class="inline-flex items-center gap-1.5 rounded-l-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
            @click="close"
        >
            <Plus class="h-4 w-4" aria-hidden="true" />
            {{ label }}
        </RouterLink>
        <button
            type="button"
            class="inline-flex items-center justify-center rounded-r-xl border-l border-white/25 bg-sky-500 px-2 py-2 text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
            aria-haspopup="menu"
            :aria-expanded="open"
            :aria-label="t('games.newGameOptions')"
            :title="t('games.newGameOptions')"
            @click="toggle"
        >
            <ChevronDown
                class="h-4 w-4 transition-transform"
                :class="open ? 'rotate-180' : ''"
                aria-hidden="true"
            />
        </button>

        <div
            v-if="open"
            class="absolute left-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1 shadow-2xl sm:left-auto sm:right-0"
            role="menu"
            :aria-label="t('games.newGameOptions')"
        >
            <button
                type="button"
                role="menuitem"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                @click="startFrom('initial')"
            >
                <ChessPawn class="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                {{ t('newGame.initialPosition') }}
            </button>
            <button
                type="button"
                role="menuitem"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                @click="startFrom('fen')"
            >
                <FileCode class="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                {{ t('newGame.customFen') }}
            </button>
            <button
                type="button"
                role="menuitem"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                @click="startFrom('import')"
            >
                <ImageUp class="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                {{ t('newGame.importScreenshot') }}
            </button>
            <button
                type="button"
                role="menuitem"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)]"
                @click="startFrom('pgn')"
            >
                <FileText class="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                {{ t('newGame.importPgn') }}
            </button>
        </div>
    </div>
</template>
