<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
    ChessPawn,
    FileCode,
    FileText,
    ImageUp,
    LoaderCircle,
    LogOut,
    Menu,
    Puzzle,
    X,
    Zap,
} from '@lucide/vue';
import { api } from '../api';
import { auth, logout } from '../auth.js';
import { setPendingGame } from '../gamePrefetch';
import { buildQuickGamePayload, describeQuickSettings } from '../quickGame';
import { settings } from '../settings';
import { playSound, unlockAudio } from '../sounds';

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const open = ref(false);
const rootEl = ref(null);
const quickLoading = ref(false);
const quickError = ref('');

const quickSummary = computed(() => describeQuickSettings(t, settings));
const accountInitials = computed(() =>
    (auth.user?.display_name || auth.user?.email || '')
        .split(/[\s@._-]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join(''),
);

async function handleLogout() {
    close();
    await logout();
}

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

watch(
    () => route.fullPath,
    () => close(),
);

async function startQuickGame() {
    if (quickLoading.value) return;
    quickLoading.value = true;
    quickError.value = '';
    if (settings.soundEnabled) unlockAudio();
    try {
        const game = await api.createGame(buildQuickGamePayload(settings));
        setPendingGame({ ...game, messages: [] });
        close();
        if (settings.soundEnabled) playSound('newGame');
        await router.push({ name: 'game', params: { id: game.id } });
    } catch (e) {
        quickError.value = e.message;
    } finally {
        quickLoading.value = false;
    }
}
</script>

<template>
    <div ref="rootEl" class="relative inline-flex sm:hidden">
        <button
            type="button"
            class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)]"
            :aria-label="t('nav.menu')"
            :title="t('nav.menu')"
            aria-haspopup="menu"
            :aria-expanded="open"
            @click="toggle"
        >
            <X v-if="open" class="h-4 w-4" aria-hidden="true" />
            <Menu v-else class="h-4 w-4" aria-hidden="true" />
        </button>

        <div
            v-if="open"
            class="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-2 shadow-2xl"
            role="menu"
            :aria-label="t('nav.menu')"
        >
            <div class="grid gap-0.5">
                <RouterLink
                    to="/games"
                    class="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition"
                    :class="
                        route.name === 'games'
                            ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                            : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                    "
                    @click="close"
                >
                    <ChessPawn class="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    {{ t('nav.games') }}
                </RouterLink>
                <RouterLink
                    to="/puzzles/daily"
                    class="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition"
                    :class="
                        route.name === 'daily-puzzle'
                            ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                            : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                    "
                    @click="close"
                >
                    <Puzzle class="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    {{ t('nav.puzzle') }}
                </RouterLink>
            </div>

            <div class="my-2 border-t border-[var(--line)]"></div>
            <p class="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-2)]">
                {{ t('nav.newGame') }}
            </p>

            <button
                type="button"
                role="menuitem"
                :disabled="quickLoading"
                class="flex min-h-11 w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-soft)] disabled:cursor-not-allowed disabled:opacity-50"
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

            <div class="mt-1 grid grid-cols-2 gap-0.5">
                <RouterLink
                    to="/games/new"
                    class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                    @click="close"
                >
                    <ChessPawn class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    {{ t('newGame.initialPosition') }}
                </RouterLink>
                <RouterLink
                    :to="{ name: 'new-game', query: { source: 'fen' } }"
                    class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                    @click="close"
                >
                    <FileCode class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    {{ t('newGame.customFen') }}
                </RouterLink>
                <RouterLink
                    :to="{ name: 'new-game', query: { source: 'import' } }"
                    class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                    @click="close"
                >
                    <ImageUp class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    {{ t('newGame.importScreenshot') }}
                </RouterLink>
                <RouterLink
                    :to="{ name: 'new-game', query: { source: 'pgn' } }"
                    class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                    @click="close"
                >
                    <FileText class="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    {{ t('newGame.importPgn') }}
                </RouterLink>
            </div>

            <div
                v-if="auth.mode !== 'none' && auth.user"
                class="mt-2 border-t border-[var(--line)] pt-2"
            >
                <div class="flex items-center gap-2 px-2 py-1.5">
                    <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-[11px] font-bold text-[var(--accent)]">
                        {{ accountInitials || '?' }}
                    </span>
                    <div class="min-w-0">
                        <div class="truncate text-xs font-semibold text-[var(--ink-strong)]">
                            {{ auth.user.display_name || auth.user.email }}
                        </div>
                        <div class="truncate text-[10px] text-[var(--muted)]">{{ auth.user.email }}</div>
                    </div>
                </div>
                <button
                    v-if="auth.mode === 'password' || auth.mode === 'oidc'"
                    type="button"
                    class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--danger)] transition hover:bg-red-500/10"
                    @click="handleLogout"
                >
                    <LogOut class="h-3.5 w-3.5" aria-hidden="true" />
                    {{ t('auth.logout') }}
                </button>
            </div>
        </div>
    </div>
</template>
