<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { settings } from '../settings.js';
import { engineLevelInfo } from '../chessUtils.js';
import { BOARD_THEMES, BOARD_THEME_IDS, PIECE_SETS } from '../boardThemes.js';

defineProps({
    open: { type: Boolean, default: false },
});

const emit = defineEmits(['close']);

const { t } = useI18n();
const showKey = ref(false);
const base = import.meta.env.BASE_URL || '/';

const levelInfo = computed(() => engineLevelInfo(settings.defaultEngineLevel));
const bandLabel = computed(() => t(`levels.bands.${levelInfo.value.bandKey}`));

const pieceSetLabels = computed(() =>
    Object.fromEntries(PIECE_SETS.map((id) => [id, t(`pieceSets.${id}`)])),
);

function selectTheme(theme) {
    settings.theme = theme;
}
</script>

<template>
    <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4 backdrop-blur-sm"
        role="presentation"
        @click.self="emit('close')"
    >
        <div
            class="thin-scroll max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            :aria-label="t('settings.title')"
        >
            <div class="flex items-start justify-between gap-3">
                <div>
                    <h2 class="text-lg font-bold tracking-tight text-[var(--ink-strong)]">{{ t('settings.title') }}</h2>
                    <p class="mt-0.5 text-xs text-[var(--muted)]">{{ t('settings.subtitle') }}</p>
                </div>
                <button
                    type="button"
                    class="rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('close')"
                >
                    {{ t('common.close') }}
                </button>
            </div>

            <div class="mt-5 space-y-5">
                <section>
                    <h3 class="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                        {{ t('settings.appearance') }}
                    </h3>
                    <div class="mt-2 grid gap-3 sm:grid-cols-2">
                        <div>
                            <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('settings.theme') }}</span>
                            <div class="mt-1.5 grid grid-cols-2 gap-1.5">
                                <button
                                    type="button"
                                    class="rounded-xl border px-3 py-2 text-xs font-semibold transition"
                                    :class="
                                        settings.theme === 'light'
                                            ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                            : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                    "
                                    @click="selectTheme('light')"
                                >
                                    {{ t('settings.themeLight') }}
                                </button>
                                <button
                                    type="button"
                                    class="rounded-xl border px-3 py-2 text-xs font-semibold transition"
                                    :class="
                                        settings.theme === 'dark'
                                            ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                            : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                    "
                                    @click="selectTheme('dark')"
                                >
                                    {{ t('settings.themeDark') }}
                                </button>
                            </div>
                        </div>
                        <label class="block">
                            <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('settings.language') }}</span>
                            <select
                                v-model="settings.language"
                                class="mt-1.5 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                            >
                                <option value="en">{{ t('settings.languageEnglish') }}</option>
                                <option value="es">{{ t('settings.languageSpanish') }}</option>
                            </select>
                        </label>
                    </div>
                </section>

                <section>
                    <h3 class="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                        {{ t('settings.board') }}
                    </h3>
                    <div class="mt-2">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('settings.boardTheme') }}</span>
                        <div class="mt-1.5 grid gap-2 sm:grid-cols-2">
                            <button
                                v-for="id in BOARD_THEME_IDS"
                                :key="id"
                                type="button"
                                class="flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-medium transition"
                                :class="
                                    settings.boardTheme === id
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="settings.boardTheme = id"
                            >
                                <span
                                    class="grid h-7 w-7 shrink-0 grid-cols-2 overflow-hidden rounded-md ring-1 ring-[var(--line)]"
                                >
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].light }"></span>
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].dark }"></span>
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].dark }"></span>
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].light }"></span>
                                </span>
                                <span>{{ t(`boardThemes.${id}`) }}</span>
                            </button>
                        </div>
                    </div>

                    <label class="mt-4 block">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('settings.pieceSet') }}</span>
                        <div class="mt-1.5 flex items-center gap-2">
                            <span
                                class="flex h-10 w-14 shrink-0 items-center justify-center rounded-lg border border-[var(--line)]"
                                :style="{
                                    background: `linear-gradient(135deg, ${BOARD_THEMES[settings.boardTheme].light} 50%, ${BOARD_THEMES[settings.boardTheme].dark} 50%)`,
                                }"
                            >
                                <img :src="`${base}pieces/${settings.pieceSet}/wN.svg`" alt="" class="h-8 w-8" />
                            </span>
                            <select
                                v-model="settings.pieceSet"
                                class="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                            >
                                <option v-for="id in PIECE_SETS" :key="id" :value="id">
                                    {{ pieceSetLabels[id] }}
                                </option>
                            </select>
                        </div>
                    </label>
                </section>

                <section>
                    <label class="block">
                        <span class="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[var(--ink-muted)]">
                            <span>{{ t('settings.defaultLevel') }}</span>
                            <span class="text-[var(--accent)]">
                                {{ t('levels.full', {
                                    band: bandLabel,
                                    level: settings.defaultEngineLevel,
                                    elo: levelInfo.eloLabel,
                                }) }}
                            </span>
                        </span>
                        <input
                            v-model.number="settings.defaultEngineLevel"
                            type="range"
                            min="0"
                            max="20"
                            step="1"
                            class="mt-2 w-full accent-sky-500"
                        />
                        <span class="mt-1 block text-xs text-[var(--muted-2)]">
                            {{ t('settings.defaultLevelHelp') }} {{ t('levels.eloHint') }}
                        </span>
                    </label>
                </section>

                <section class="rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-4">
                    <h3 class="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                        {{ t('settings.ai') }}
                    </h3>
                    <label class="mt-2 block">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('settings.apiKey') }}</span>
                        <div class="mt-1.5 flex gap-2">
                            <input
                                v-model="settings.llmApiKey"
                                :type="showKey ? 'text' : 'password'"
                                autocomplete="off"
                                spellcheck="false"
                                :placeholder="t('settings.apiKeyPlaceholder')"
                                class="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 font-mono text-xs text-[var(--ink-soft)] placeholder:font-sans placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                            />
                            <button
                                type="button"
                                class="rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                                @click="showKey = !showKey"
                            >
                                {{ showKey ? t('settings.hideKey') : t('settings.showKey') }}
                            </button>
                        </div>
                    </label>
                    <p class="mt-2 text-xs leading-relaxed text-[var(--muted-2)]">{{ t('settings.apiKeyHelp') }}</p>
                </section>

                <p class="text-center text-[11px] text-[var(--muted-2)]">{{ t('settings.savedAutomatically') }}</p>
            </div>
        </div>
    </div>
</template>
