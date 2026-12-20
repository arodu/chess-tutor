<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    Gauge,
    KeyRound,
    LayoutGrid,
    LoaderCircle,
    Moon,
    Palette,
    Sun,
    Trash2,
    Users,
    X,
} from '@lucide/vue';
import { api } from '../api';
import { auth } from '../auth.js';
import { settings } from '../settings.js';
import { engineLevelInfo } from '../chessUtils.js';
import { BOARD_THEMES, BOARD_THEME_IDS, PIECE_SETS } from '../themes/boards.js';
import { THEMES, themeDescription, themeLabel } from '../themes/index.js';
import { LOCALES } from '../locales/index.js';

const props = defineProps({
    open: { type: Boolean, default: false },
});

const emit = defineEmits(['close']);

const { t, locale } = useI18n();
const activeTab = ref('appearance');
const base = import.meta.env.BASE_URL || '/';
const health = ref(null);
const users = ref([]);
const usersLoading = ref(false);
const usersError = ref('');
const creatingUser = ref(false);
const resettingUserId = ref(null);
const resetPassword = ref('');
const resettingPassword = ref(false);
const newUser = reactive({ name: '', email: '', password: '' });

const llmAvailable = computed(() => !health.value || health.value.llm_available !== false);

async function refreshHealth() {
    try {
        health.value = await api.health();
    } catch {
        health.value = null;
    }
}

async function loadUsers() {
    if (!auth.canManageUsers) {
        users.value = [];
        return;
    }
    usersLoading.value = true;
    usersError.value = '';
    try {
        users.value = await api.listUsers();
    } catch (e) {
        usersError.value = e.message;
    } finally {
        usersLoading.value = false;
    }
}

async function createUser() {
    if (creatingUser.value) return;
    creatingUser.value = true;
    usersError.value = '';
    try {
        await api.createUser({ ...newUser });
        newUser.name = '';
        newUser.email = '';
        newUser.password = '';
        await loadUsers();
    } catch (e) {
        usersError.value = e.message;
    } finally {
        creatingUser.value = false;
    }
}

function startResetPassword(user) {
    resettingUserId.value = user.id;
    resetPassword.value = '';
    usersError.value = '';
}

function cancelResetPassword() {
    resettingUserId.value = null;
    resetPassword.value = '';
    resettingPassword.value = false;
}

async function saveResetPassword(user) {
    if (resettingPassword.value || resetPassword.value.length < 8) return;
    usersError.value = '';
    resettingPassword.value = true;
    try {
        await api.resetUserPassword(user.id, resetPassword.value);
        cancelResetPassword();
    } catch (e) {
        usersError.value = e.message;
    } finally {
        resettingPassword.value = false;
    }
}

async function removeUser(user) {
    const label = user.display_name || user.email;
    if (!window.confirm(t('settings.deleteUserConfirm', { name: label }))) return;
    usersError.value = '';
    try {
        await api.deleteUser(user.id);
        await loadUsers();
    } catch (e) {
        usersError.value = e.message;
    }
}

watch(
    () => props.open,
    (isOpen) => {
        if (!isOpen) {
            cancelResetPassword();
            return;
        }
        refreshHealth();
        if (auth.canManageUsers) loadUsers();
        else if (activeTab.value === 'users') activeTab.value = 'appearance';
    },
    { immediate: true },
);

watch(llmAvailable, (available) => {
    if (!available) settings.explainMoves = false;
});

function onExplainMovesChange(event) {
    if (!llmAvailable.value) {
        settings.explainMoves = false;
        return;
    }
    settings.explainMoves = event.target.checked;
}

const levelInfo = computed(() => engineLevelInfo(settings.defaultEngineLevel));
const bandLabel = computed(() => t(`levels.bands.${levelInfo.value.bandKey}`));
const pieceSetLabels = computed(() =>
    Object.fromEntries(PIECE_SETS.map((id) => [id, t(`pieceSets.${id}`)])),
);

const themeOptions = computed(() =>
    THEMES.map((theme) => ({
        ...theme,
        displayLabel: themeLabel(theme, locale.value),
        displayDescription: themeDescription(theme, locale.value),
    })),
);

const quickColorOptions = computed(() => [
    { id: 'white', label: t('settings.quickGameColorWhite') },
    { id: 'black', label: t('settings.quickGameColorBlack') },
    { id: 'random', label: t('settings.quickGameColorRandom') },
]);

const boardPreviewSquares = [
    { light: true, piece: 'wN' },   // white piece on light square
    { light: false, piece: 'wK' },  // white piece on dark square
    { light: false, piece: 'bN' },  // black piece on dark square
    { light: true, piece: 'bQ' },   // black piece on light square
];

const tabs = computed(() => {
    const list = [
        { id: 'appearance', label: t('settings.tabAppearance') },
        { id: 'board', label: t('settings.tabBoard') },
        { id: 'game', label: t('settings.tabGame') },
    ];
    if (auth.canManageUsers) list.push({ id: 'users', label: t('settings.tabUsers') });
    return list;
});

function applyThemeDefaults(theme) {
    const defaults = theme?.defaults;
    if (!defaults) return;
    if (BOARD_THEME_IDS.includes(defaults.boardTheme)) {
        settings.boardTheme = defaults.boardTheme;
    }
    if (PIECE_SETS.includes(defaults.pieceSet)) {
        settings.pieceSet = defaults.pieceSet;
    }
}

function selectDesign(theme) {
    settings.design = theme.id;
    if (settings.linkBoardToTheme) applyThemeDefaults(theme);
}

function onLinkBoardChange(event) {
    const checked = Boolean(event.target.checked);
    settings.linkBoardToTheme = checked;
    if (checked) {
        applyThemeDefaults(THEMES.find((theme) => theme.id === settings.design));
    }
}

function selectBoardTheme(id) {
    settings.linkBoardToTheme = false;
    settings.boardTheme = id;
}

function selectPieceSet(event) {
    settings.linkBoardToTheme = false;
    settings.pieceSet = event.target.value;
}

function selectTheme(theme) {
    settings.theme = theme;
}

function onKeydown(event) {
    if (event.key === 'Escape' && props.open) emit('close');
}

onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
    <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--overlay)] p-4 backdrop-blur-sm"
        role="presentation"
        @click.self="emit('close')"
    >
        <div
            class="thin-scroll max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            :aria-label="t('settings.title')"
        >
            <div class="flex items-start justify-between gap-3">
                <div>
                    <h2 class="text-lg font-bold tracking-tight text-[var(--ink-strong)]">
                        {{ t('settings.title') }}
                    </h2>
                    <p class="mt-0.5 text-xs text-[var(--muted)]">{{ t('settings.subtitle') }}</p>
                </div>
                <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('close')"
                >
                    <X class="h-3.5 w-3.5" aria-hidden="true" />
                    {{ t('common.close') }}
                </button>
            </div>

            <div
                class="mt-4 grid gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-1"
                :class="tabs.length > 3 ? 'grid-cols-4' : 'grid-cols-3'"
                role="tablist"
                :aria-label="t('settings.title')"
            >
                <button
                    v-for="tab in tabs"
                    :key="tab.id"
                    type="button"
                    role="tab"
                    class="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition"
                    :class="
                        activeTab === tab.id
                            ? 'bg-[var(--surface)] text-[var(--ink-strong)] ring-1 ring-inset ring-[var(--line)]'
                            : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                    "
                    :aria-selected="activeTab === tab.id"
                    @click="activeTab = tab.id"
                >
                    <Palette v-if="tab.id === 'appearance'" class="h-3.5 w-3.5" aria-hidden="true" />
                    <LayoutGrid v-else-if="tab.id === 'board'" class="h-3.5 w-3.5" aria-hidden="true" />
                    <Gauge v-else-if="tab.id === 'game'" class="h-3.5 w-3.5" aria-hidden="true" />
                    <Users v-else class="h-3.5 w-3.5" aria-hidden="true" />
                    {{ tab.label }}
                </button>
            </div>

            <div class="mt-4">
                <section v-if="activeTab === 'appearance'" class="space-y-4" role="tabpanel">
                    <div class="grid gap-3 sm:grid-cols-2">
                        <div>
                            <span class="text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('settings.colorMode') }}
                            </span>
                            <div class="mt-1.5 grid grid-cols-2 gap-1.5">
                                <button
                                    type="button"
                                    class="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition"
                                    :class="
                                        settings.theme === 'light'
                                            ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                            : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                    "
                                    @click="selectTheme('light')"
                                >
                                    <Sun class="h-3.5 w-3.5" aria-hidden="true" />
                                    {{ t('settings.themeLight') }}
                                </button>
                                <button
                                    type="button"
                                    class="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition"
                                    :class="
                                        settings.theme === 'dark'
                                            ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                            : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                    "
                                    @click="selectTheme('dark')"
                                >
                                    <Moon class="h-3.5 w-3.5" aria-hidden="true" />
                                    {{ t('settings.themeDark') }}
                                </button>
                            </div>
                        </div>
                        <label class="block">
                            <span class="text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('settings.language') }}
                            </span>
                            <select
                                v-model="settings.language"
                                class="mt-1.5 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                            >
                                <option
                                    v-for="localeOption in LOCALES"
                                    :key="localeOption.code"
                                    :value="localeOption.code"
                                >
                                    {{ localeOption.label }}
                                </option>
                            </select>
                        </label>
                    </div>

                    <div>
                        <span class="text-xs font-medium text-[var(--ink-muted)]">
                            {{ t('settings.themes') }}
                        </span>
                        <p class="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                            {{ t('settings.themesHelp') }}
                        </p>
                        <div class="mt-2 grid grid-cols-2 gap-1.5">
                            <button
                                v-for="theme in themeOptions"
                                :key="theme.id"
                                type="button"
                                class="flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition"
                                :class="
                                    settings.design === theme.id
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                :title="theme.displayDescription"
                                :aria-pressed="settings.design === theme.id"
                                @click="selectDesign(theme)"
                            >
                                <span
                                    class="grid h-5 w-5 shrink-0 grid-cols-2 overflow-hidden rounded-[3px] ring-1 ring-[var(--line)]"
                                    aria-hidden="true"
                                >
                                    <span :style="{ backgroundColor: theme.swatches?.[0] || '#ffffff' }"></span>
                                    <span :style="{ backgroundColor: theme.swatches?.[1] || '#111111' }"></span>
                                    <span :style="{ backgroundColor: theme.swatches?.[1] || '#111111' }"></span>
                                    <span :style="{ backgroundColor: theme.swatches?.[0] || '#ffffff' }"></span>
                                </span>
                                <span class="truncate font-semibold">{{ theme.displayLabel }}</span>
                            </button>
                        </div>
                    </div>

                    <label
                        class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft-2)] px-3 py-2.5 transition hover:bg-[var(--surface-soft)]"
                    >
                        <input
                            type="checkbox"
                            class="mt-0.5 accent-sky-500"
                            :checked="settings.linkBoardToTheme"
                            @change="onLinkBoardChange"
                        />
                        <span class="min-w-0">
                            <span class="block text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('settings.linkBoardLabel') }}
                            </span>
                            <span class="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                                {{ t('settings.linkBoardHelp') }}
                            </span>
                        </span>
                    </label>
                </section>

                <section v-else-if="activeTab === 'board'" class="space-y-4" role="tabpanel">
                    <div class="flex items-center gap-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface-soft-2)] p-3">
                        <div
                            class="grid w-32 shrink-0 grid-cols-2 overflow-hidden rounded-xl border border-[var(--line)] shadow-md"
                            role="img"
                            :aria-label="t('settings.boardPreview')"
                        >
                            <div
                                v-for="sq in boardPreviewSquares"
                                :key="sq.piece"
                                class="flex aspect-square items-center justify-center"
                                :style="{
                                    backgroundColor: sq.light
                                        ? BOARD_THEMES[settings.boardTheme].light
                                        : BOARD_THEMES[settings.boardTheme].dark,
                                }"
                            >
                                <img
                                    :src="`${base}pieces/${settings.pieceSet}/${sq.piece}.svg`"
                                    alt=""
                                    draggable="false"
                                    class="h-[86%] w-[86%] select-none"
                                    :class="
                                        sq.piece.startsWith('w')
                                            ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]'
                                            : 'drop-shadow-[0_1px_1px_rgba(255,255,255,0.12)]'
                                    "
                                />
                            </div>
                        </div>
                        <div class="min-w-0">
                            <div class="text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('settings.boardPreview') }}
                            </div>
                            <div class="mt-1 truncate text-[11px] text-[var(--muted)]">
                                {{ t(`boardThemes.${settings.boardTheme}`) }}
                            </div>
                            <div class="truncate text-[11px] text-[var(--muted)]">
                                {{ pieceSetLabels[settings.pieceSet] }}
                            </div>
                        </div>
                    </div>

                    <div>
                        <span class="text-xs font-medium text-[var(--ink-muted)]">
                            {{ t('settings.boardTheme') }}
                        </span>
                        <div class="mt-1.5 grid grid-cols-2 gap-1.5">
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
                                :aria-pressed="settings.boardTheme === id"
                                @click="selectBoardTheme(id)"
                            >
                                <span
                                    class="grid h-6 w-6 shrink-0 grid-cols-2 overflow-hidden rounded-[3px] ring-1 ring-[var(--line)]"
                                    aria-hidden="true"
                                >
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].light }"></span>
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].dark }"></span>
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].dark }"></span>
                                    <span :style="{ backgroundColor: BOARD_THEMES[id].light }"></span>
                                </span>
                                <span class="truncate">{{ t(`boardThemes.${id}`) }}</span>
                            </button>
                        </div>
                    </div>

                    <label class="block">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">
                            {{ t('settings.pieceSet') }}
                        </span>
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
                                :value="settings.pieceSet"
                                class="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                                @change="selectPieceSet"
                            >
                                <option v-for="id in PIECE_SETS" :key="id" :value="id">
                                    {{ pieceSetLabels[id] }}
                                </option>
                            </select>
                        </div>
                        <p class="mt-2 text-[11px] leading-snug text-[var(--muted)]">
                            {{ t('settings.boardIndependentHelp') }}
                        </p>
                    </label>
                </section>

                <section v-else-if="activeTab === 'game'" class="space-y-4" role="tabpanel">
                    <label class="block">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">
                            {{ t('settings.playerName') }}
                        </span>
                        <input
                            v-model="settings.playerName"
                            type="text"
                            maxlength="40"
                            :placeholder="t('game.defaultUserName')"
                            class="mt-1.5 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                        />
                        <span class="mt-1 block text-xs text-[var(--muted-2)]">
                            {{ t('settings.playerNameHelp') }}
                        </span>
                    </label>

                    <label
                        class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft-2)] px-3 py-2.5 transition hover:bg-[var(--surface-soft)]"
                    >
                        <input
                            type="checkbox"
                            class="mt-0.5 accent-sky-500"
                            :checked="settings.soundEnabled"
                            @change="settings.soundEnabled = $event.target.checked"
                        />
                        <span class="min-w-0">
                            <span class="block text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('settings.sounds') }}
                            </span>
                            <span class="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                                {{ t('settings.soundsHelp') }}
                            </span>
                        </span>
                    </label>

                    <div>
                        <span class="text-xs font-medium text-[var(--ink-muted)]">
                            {{ t('settings.quickGameTitle') }}
                        </span>
                        <p class="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                            {{ t('settings.quickGameHelp') }}
                        </p>
                        <div class="mt-2 grid grid-cols-2 gap-1.5">
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2 text-xs font-semibold transition"
                                :class="
                                    settings.quickMode === 'engine'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                :aria-pressed="settings.quickMode === 'engine'"
                                @click="settings.quickMode = 'engine'"
                            >
                                {{ t('settings.quickGameModeEngine') }}
                            </button>
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2 text-xs font-semibold transition"
                                :class="
                                    settings.quickMode === 'study'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                :aria-pressed="settings.quickMode === 'study'"
                                @click="settings.quickMode = 'study'"
                            >
                                {{ t('settings.quickGameModeStudy') }}
                            </button>
                        </div>
                    </div>

                    <div>
                        <span class="text-xs font-medium text-[var(--ink-muted)]">
                            {{ t('settings.quickGameColor') }}
                        </span>
                        <div class="mt-1.5 grid grid-cols-3 gap-1.5">
                            <button
                                v-for="option in quickColorOptions"
                                :key="option.id"
                                type="button"
                                class="rounded-xl border px-2 py-2 text-xs font-semibold transition"
                                :class="
                                    settings.quickColor === option.id
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                :aria-pressed="settings.quickColor === option.id"
                                @click="settings.quickColor = option.id"
                            >
                                {{ option.label }}
                            </button>
                        </div>
                    </div>

                    <label class="block">
                        <span
                            class="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[var(--ink-muted)]"
                        >
                            <span>{{ t('settings.defaultLevel') }}</span>
                            <span class="text-[var(--accent)]">
                                {{
                                    t('levels.full', {
                                        band: bandLabel,
                                        level: settings.defaultEngineLevel,
                                        elo: levelInfo.eloLabel,
                                    })
                                }}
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

                    <label
                        class="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft-2)] px-3 py-2.5 transition"
                        :class="
                            llmAvailable
                                ? 'cursor-pointer hover:bg-[var(--surface-soft)]'
                                : 'cursor-not-allowed opacity-60'
                        "
                    >
                        <input
                            type="checkbox"
                            class="mt-0.5 accent-sky-500 disabled:cursor-not-allowed"
                            :checked="llmAvailable && settings.explainMoves"
                            :disabled="!llmAvailable"
                            @change="onExplainMovesChange"
                        />
                        <span class="min-w-0">
                            <span class="block text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('settings.explainMoves') }}
                            </span>
                            <span class="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                                {{
                                    llmAvailable
                                        ? t('settings.explainMovesHelp')
                                        : t('settings.explainMovesUnavailable')
                                }}
                            </span>
                        </span>
                    </label>
                </section>

                <section v-else-if="activeTab === 'users'" class="space-y-4" role="tabpanel">
                    <div>
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('settings.usersTitle') }}
                            </span>
                            <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[10px] text-[var(--muted)]">
                                {{
                                    auth.registrationEnabled
                                        ? t('settings.registrationOn')
                                        : t('settings.registrationOff')
                                }}
                            </span>
                        </div>
                        <p class="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                            {{ t('settings.usersHelp') }}
                        </p>
                    </div>

                    <p
                        v-if="usersError"
                        class="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-snug text-[var(--danger)]"
                        role="alert"
                    >
                        {{ usersError }}
                    </p>

                    <div v-if="usersLoading" class="text-xs text-[var(--muted)]">
                        {{ t('settings.usersLoading') }}
                    </div>
                    <div v-else class="space-y-1.5">
                        <div
                            v-for="user in users"
                            :key="user.id"
                            class="rounded-xl border border-[var(--line)] bg-[var(--surface-soft-2)] px-3 py-2"
                        >
                            <div class="flex items-center justify-between gap-2">
                                <div class="min-w-0">
                                    <div class="truncate text-xs font-semibold text-[var(--ink-strong)]">
                                        {{ user.display_name || user.email }}
                                    </div>
                                    <div class="truncate text-[11px] text-[var(--muted)]">
                                        {{ user.email }} · {{ t(`settings.role_${user.role}`) }}
                                    </div>
                                </div>
                                <div class="flex shrink-0 items-center gap-1">
                                    <button
                                        v-if="user.role !== 'owner'"
                                        type="button"
                                        class="inline-flex items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                                        :title="t('settings.resetPassword')"
                                        :aria-label="t('settings.resetPassword')"
                                        :aria-expanded="resettingUserId === user.id"
                                        @click="startResetPassword(user)"
                                    >
                                        <KeyRound class="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                        v-if="user.id !== auth.user?.id && user.role !== 'owner'"
                                        type="button"
                                        class="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/5 p-1.5 text-[11px] font-medium text-[var(--danger)] transition hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-40"
                                        :title="t('common.delete')"
                                        :aria-label="t('common.delete')"
                                        @click="removeUser(user)"
                                    >
                                        <Trash2 class="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                            <form
                                v-if="resettingUserId === user.id"
                                class="mt-2 flex flex-wrap items-center gap-1.5"
                                @submit.prevent="saveResetPassword(user)"
                            >
                                <label class="min-w-0 flex-1">
                                    <span class="sr-only">{{ t('settings.resetPassword') }}</span>
                                    <input
                                        v-model="resetPassword"
                                        type="password"
                                        minlength="8"
                                        required
                                        autocomplete="new-password"
                                        :placeholder="t('auth.password')"
                                        class="w-full rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-xs text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                                    />
                                </label>
                                <button
                                    type="submit"
                                    :disabled="resettingPassword || resetPassword.length < 8"
                                    class="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <LoaderCircle
                                        v-if="resettingPassword"
                                        class="h-3.5 w-3.5 animate-spin"
                                        aria-hidden="true"
                                    />
                                    {{ t('common.save') }}
                                </button>
                                <button
                                    type="button"
                                    class="rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)]"
                                    @click="cancelResetPassword"
                                >
                                    {{ t('common.cancel') }}
                                </button>
                            </form>
                        </div>
                    </div>

                    <form
                        class="space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft-2)] p-3"
                        @submit.prevent="createUser"
                    >
                        <div class="text-xs font-semibold text-[var(--ink-muted)]">
                            {{ t('settings.createUser') }}
                        </div>
                        <label class="block">
                            <span class="text-[11px] font-medium text-[var(--ink-muted)]">{{ t('auth.name') }}</span>
                            <input
                                v-model="newUser.name"
                                type="text"
                                maxlength="80"
                                class="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                            />
                        </label>
                        <label class="block">
                            <span class="text-[11px] font-medium text-[var(--ink-muted)]">{{ t('auth.email') }}</span>
                            <input
                                v-model="newUser.email"
                                type="email"
                                required
                                class="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                            />
                        </label>
                        <label class="block">
                            <span class="text-[11px] font-medium text-[var(--ink-muted)]">{{ t('auth.password') }}</span>
                            <input
                                v-model="newUser.password"
                                type="password"
                                minlength="8"
                                required
                                autocomplete="new-password"
                                class="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                            />
                        </label>
                        <button
                            type="submit"
                            :disabled="creatingUser"
                            class="inline-flex w-full items-center justify-center rounded-lg bg-sky-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {{
                                creatingUser
                                    ? t('settings.creatingUser')
                                    : t('settings.createUserButton')
                            }}
                        </button>
                    </form>
                </section>
            </div>

            <p class="mt-4 text-center text-[11px] text-[var(--muted-2)]">
                {{ t('settings.savedAutomatically') }}
            </p>
        </div>
    </div>
</template>
