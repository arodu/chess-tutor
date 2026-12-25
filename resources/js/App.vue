<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { Moon, Settings, Sun } from '@lucide/vue';
import AuthScreen from './components/AuthScreen.vue';
import BrandIcon from './components/BrandIcon.vue';
import MobileNav from './components/MobileNav.vue';
import NewGameMenu from './components/NewGameMenu.vue';
import SettingsModal from './components/SettingsModal.vue';
import UserMenu from './components/UserMenu.vue';
import { accessExpired, renewSession } from './accessSession.js';
import { auth, loadAuth } from './auth.js';
import { initSettingsSync } from './settingsSync.js';
import { settings } from './settings.js';

const { t, locale } = useI18n();
const route = useRoute();
const settingsOpen = ref(false);
const isGameRoute = computed(() => ['game', 'daily-puzzle'].includes(route.name));

let onAuthRequired = null;
let onOpenSettings = null;

onMounted(() => {
    loadAuth();
    initSettingsSync();
    onAuthRequired = () => {
        loadAuth();
    };
    onOpenSettings = () => {
        settingsOpen.value = true;
    };
    window.addEventListener('chess-tutor-auth-required', onAuthRequired);
    window.addEventListener('chess-tutor-open-settings', onOpenSettings);
});

onBeforeUnmount(() => {
    if (onAuthRequired) window.removeEventListener('chess-tutor-auth-required', onAuthRequired);
    if (onOpenSettings) window.removeEventListener('chess-tutor-open-settings', onOpenSettings);
});

watch(
    () => auth.authenticated,
    (authenticated) => {
        if (!authenticated) settingsOpen.value = false;
    },
);

const commitDate = new Date(__APP_COMMIT_DATE__);
const commitSha = __APP_COMMIT_SHA__;
const versionLabel = computed(() => {
    if (Number.isNaN(commitDate.getTime())) return '';
    const dateLocale = locale.value === 'es' ? 'es-ES' : 'en-US';
    const date = new Intl.DateTimeFormat(dateLocale, {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(commitDate);
    return commitSha ? t('footer.version', { sha: commitSha, date }) : t('footer.updated', { date });
});

function toggleTheme() {
    settings.theme = settings.theme === 'light' ? 'dark' : 'light';
}
</script>

<template>
    <div
        v-if="auth.loading"
        class="flex min-h-screen items-center justify-center px-4 text-sm text-[var(--muted)]"
    >
        {{ t('auth.loading') }}
    </div>
    <AuthScreen v-else-if="auth.mode !== 'none' && !auth.authenticated" />
    <div v-else class="flex min-h-screen flex-col">
        <header
            class="app-header sticky top-0 z-40 border-b backdrop-blur"
            :class="isGameRoute ? 'app-header-game' : ''"
        >
            <div class="mx-auto flex max-w-6xl flex-nowrap items-center justify-between gap-2 px-4 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] sm:flex-wrap sm:gap-x-3 sm:gap-y-3 sm:py-3">
                <RouterLink to="/games" class="order-1 flex min-w-0 items-center gap-3">
                    <span class="app-brand-mark" aria-hidden="true">
                        <BrandIcon />
                    </span>
                    <span class="flex flex-col">
                        <span class="app-brand-name truncate text-base font-bold tracking-tight text-[var(--ink-strong)]">{{ t('app.title') }}</span>
                        <span class="hidden text-xs text-[var(--muted)] sm:block">{{ t('app.tagline') }}</span>
                    </span>
                </RouterLink>

                <nav class="order-3 hidden w-full flex-wrap items-center gap-x-1 gap-y-0.5 text-sm sm:order-2 sm:ml-auto sm:flex sm:w-auto sm:flex-nowrap">
                    <RouterLink
                        to="/games"
                        class="whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium transition sm:px-3"
                        :class="
                            route.name === 'games'
                                ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                                : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                        "
                    >
                        {{ t('nav.games') }}
                    </RouterLink>
                    <NewGameMenu :label="t('nav.newGame')" variant="nav" />
                    <RouterLink
                        to="/puzzles/daily"
                        class="whitespace-nowrap rounded-lg px-2.5 py-1.5 font-medium transition sm:px-3"
                        :class="
                            route.name === 'daily-puzzle'
                                ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                                : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                        "
                    >
                        {{ t('nav.puzzle') }}
                    </RouterLink>
                </nav>

                <div class="order-2 flex shrink-0 items-center gap-1 sm:order-3">
                    <button
                        type="button"
                        class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)] sm:h-auto sm:w-auto sm:p-2"
                        :title="settings.theme === 'light' ? t('theme.toggleToDark') : t('theme.toggleToLight')"
                        :aria-label="settings.theme === 'light' ? t('theme.toggleToDark') : t('theme.toggleToLight')"
                        @click="toggleTheme"
                    >
                        <Moon v-if="settings.theme === 'light'" class="h-4 w-4" aria-hidden="true" />
                        <Sun v-else class="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)] sm:h-auto sm:w-auto sm:p-2"
                        :title="t('settings.open')"
                        :aria-label="t('settings.open')"
                        @click="settingsOpen = true"
                    >
                        <Settings class="h-4 w-4" aria-hidden="true" />
                    </button>
                    <UserMenu class="hidden sm:inline-flex" />
                    <MobileNav />
                </div>
            </div>
        </header>

        <div v-if="accessExpired" class="border-b border-red-500/30 bg-red-500/10">
            <div
                class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm text-[var(--danger)]"
            >
                <span>{{ t('errors.sessionExpiredBanner') }}</span>
                <button
                    type="button"
                    class="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-semibold text-[var(--danger)] transition hover:bg-red-500/20"
                    @click="renewSession"
                >
                    {{ t('errors.renewSession') }}
                </button>
            </div>
        </div>

        <main
            class="mx-auto w-full max-w-6xl flex-1 px-4"
            :class="isGameRoute ? 'py-3 lg:py-6' : 'py-6'"
        >
            <RouterView :key="route.fullPath" />
        </main>

        <footer
            class="app-footer mt-auto border-t backdrop-blur"
            :class="isGameRoute ? 'hidden lg:block' : ''"
        >
            <div
                class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--muted)] sm:flex-row"
            >
                <span>{{ t('footer.project') }}</span>
                <div class="flex flex-col items-center gap-2 sm:flex-row sm:gap-4">
                    <span v-if="versionLabel" class="tabular-nums">{{ versionLabel }}</span>
                    <a
                        href="https://github.com/arodu/chess-tutor"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-2 rounded-lg px-2 py-1 font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                        :aria-label="t('footer.repository')"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            class="h-4 w-4"
                            aria-hidden="true"
                        >
                            <path
                                d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
                            />
                        </svg>
                        <span>{{ t('footer.repository') }}</span>
                    </a>
                </div>
            </div>
        </footer>

        <SettingsModal :open="settingsOpen" @close="settingsOpen = false" />
    </div>
</template>
