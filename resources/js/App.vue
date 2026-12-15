<script setup>
import { ref } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import SettingsModal from './components/SettingsModal.vue';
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

        <main class="mx-auto max-w-6xl px-4 py-6">
            <RouterView />
        </main>

        <SettingsModal :open="settingsOpen" @close="settingsOpen = false" />
    </div>
</template>
