<script setup>
import { ref } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import SettingsModal from './components/SettingsModal.vue';
import { accessExpired, renewSession } from './accessSession.js';
import { settings } from './settings.js';

const { t } = useI18n();
const route = useRoute();
const settingsOpen = ref(false);

function toggleTheme() {
    settings.theme = settings.theme === 'light' ? 'dark' : 'light';
}
</script>

<template>
    <div class="min-h-screen">
        <header class="sticky top-0 z-40 border-b border-[var(--line-soft)] bg-[var(--header)] backdrop-blur">
            <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
                <RouterLink to="/games" class="flex items-center gap-3">
                    <span
                        class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-2xl leading-none text-white shadow-lg shadow-sky-500/20"
                    >
                        ♞
                    </span>
                    <span class="flex flex-col">
                        <span class="text-base font-bold tracking-tight text-[var(--ink-strong)]">{{ t('app.title') }}</span>
                        <span class="hidden text-xs text-[var(--muted)] sm:block">{{ t('app.tagline') }}</span>
                    </span>
                </RouterLink>

                <div class="flex items-center gap-2">
                    <nav class="flex items-center gap-1 text-sm">
                        <RouterLink
                            to="/games"
                            class="rounded-lg px-3 py-1.5 font-medium transition"
                            :class="
                                route.name === 'games'
                                    ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                            "
                        >
                            {{ t('nav.games') }}
                        </RouterLink>
                        <RouterLink
                            to="/games/new"
                            class="rounded-lg px-3 py-1.5 font-medium transition"
                            :class="
                                route.name === 'new-game'
                                    ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                            "
                        >
                            {{ t('nav.newGame') }}
                        </RouterLink>
                        <RouterLink
                            to="/puzzles/daily"
                            class="rounded-lg px-3 py-1.5 font-medium transition"
                            :class="
                                route.name === 'daily-puzzle'
                                    ? 'bg-[var(--surface-hover)] text-[var(--ink-strong)]'
                                    : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                            "
                        >
                            {{ t('nav.puzzle') }}
                        </RouterLink>
                    </nav>

                    <div class="ml-1 flex items-center gap-1">
                        <button
                            type="button"
                            class="rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-2 text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)]"
                            :title="settings.theme === 'light' ? t('theme.toggleToDark') : t('theme.toggleToLight')"
                            :aria-label="settings.theme === 'light' ? t('theme.toggleToDark') : t('theme.toggleToLight')"
                            @click="toggleTheme"
                        >
                            <svg
                                v-if="settings.theme === 'light'"
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.8"
                                class="h-4 w-4"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"
                                />
                            </svg>
                            <svg
                                v-else
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.8"
                                class="h-4 w-4"
                            >
                                <circle cx="12" cy="12" r="4" />
                                <path
                                    stroke-linecap="round"
                                    d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"
                                />
                            </svg>
                        </button>
                        <button
                            type="button"
                            class="rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-2 text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)]"
                            :title="t('settings.open')"
                            :aria-label="t('settings.open')"
                            @click="settingsOpen = true"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.8"
                                class="h-4 w-4"
                            >
                                <circle cx="12" cy="12" r="3" />
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.65 8.86a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c0 .68.4 1.3 1.03 1.56H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z"
                                />
                            </svg>
                        </button>
                    </div>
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

        <main class="mx-auto max-w-6xl px-4 py-6">
            <RouterView />
        </main>

        <footer class="mt-10 border-t border-[var(--line-soft)] bg-[var(--header)] backdrop-blur">
            <div
                class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-[var(--muted)] sm:flex-row"
            >
                <span>{{ t('footer.project') }}</span>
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
        </footer>

        <SettingsModal :open="settingsOpen" @close="settingsOpen = false" />
    </div>
</template>
