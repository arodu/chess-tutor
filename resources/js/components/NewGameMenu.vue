<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
    ChessPawn,
    ChevronDown,
    FileCode,
    FileText,
    ImageUp,
    LoaderCircle,
    Plus,
    Zap,
} from '@lucide/vue';
import { api } from '../api';
import { setPendingGame } from '../gamePrefetch';
import { buildQuickGamePayload, normalizeQuickSettings } from '../quickGame';
import { settings } from '../settings';

const props = defineProps({
    label: { type: String, required: true },
    variant: { type: String, default: 'split' },
});

const router = useRouter();
const route = useRoute();
const { t } = useI18n();
const open = ref(false);
const rootEl = ref(null);
const quickLoading = ref(false);
const quickError = ref('');

const isNav = computed(() => props.variant === 'nav');

const quickSummary = computed(() => {
    const { mode, color, level } = normalizeQuickSettings(settings);
    const colorLabel =
        color === 'white'
            ? t('settings.quickGameColorWhite')
            : color === 'black'
              ? t('settings.quickGameColorBlack')
              : t('settings.quickGameColorRandom');
    return mode === 'study'
        ? t('games.quickGameSummaryStudy', { color: colorLabel })
        : t('games.quickGameSummaryEngine', { level, color: colorLabel });
});

function close() {
    open.value = false;
    quickError.value = '';
}

function toggle() {
    quickError.value = '';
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

async function startQuickGame() {
    if (quickLoading.value) return;
    quickLoading.value = true;
    quickError.value = '';
    try {
        const game = await api.createGame(buildQuickGamePayload(settings));
        setPendingGame({ ...game, messages: [] });
        close();
        await router.push({ name: 'game', params: { id: game.id } });
    } catch (e) {
        quickError.value = e.message;
    } finally {
        quickLoading.value = false;
    }
}
</script>

<template>
    <div ref="rootEl" class="relative inline-flex">
        <button
            v-if="isNav"
            type="button"
            class="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium transition sm:px-3"
            :class="
                route.name === 'new-game' || open
                    ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            aria-haspopup="menu"
            :aria-expanded="open"
            @click="toggle"
        >
            {{ label }}
            <ChevronDown
                class="h-3.5 w-3.5 transition-transform"
                :class="open ? 'rotate-180' : ''"
                aria-hidden="true"
            />
        </button>
        <template v-else>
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
        </template>

        <div
            v-if="open"
            class="absolute left-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1 shadow-2xl"
            :class="isNav ? 'w-60' : 'w-56 sm:left-auto sm:right-0'"
            role="menu"
            :aria-label="t('games.newGameOptions')"
        >
            <button
                type="button"
                role="menuitem"
                :disabled="quickLoading"
                class="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                @click="startQuickGame"
            >
                <LoaderCircle
                    v-if="quickLoading"
                    class="mt-0.5 h-4 w-4 shrink-0 animate-spin text-[var(--accent)]"
                    aria-hidden="true"
                />
                <Zap v-else class="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span class="min-w-0">
                    <span class="block font-semibold">
                        {{ quickLoading ? t('games.quickGameStarting') : t('games.quickGame') }}
                    </span>
                    <span class="mt-0.5 block text-[10px] font-normal leading-snug text-[var(--muted)]">
                        {{ quickSummary }}
                    </span>
                </span>
            </button>
            <p
                v-if="quickError"
                class="mx-1 mb-1 mt-1 rounded-lg bg-red-500/10 px-2 py-1.5 text-[11px] leading-snug text-[var(--danger)]"
                role="alert"
            >
                {{ quickError }}
            </p>
            <div class="my-1 border-t border-[var(--line)]"></div>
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
