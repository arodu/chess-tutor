<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
    ArrowRight,
    ArrowUp,
    ChartColumn,
    ChessPawn,
    CircleCheck,
    CircleDashed,
    Clock,
    Cpu,
    History,
    LoaderCircle,
    Play,
    Plus,
    Puzzle,
    RefreshCw,
    ScanEye,
    Search,
    Sparkles,
    Trash2,
} from '@lucide/vue';
import NewGameMenu from '../components/NewGameMenu.vue';
import { api } from '../api';
import { engineLevelInfo, relativeTime } from '../chessUtils';
import { formatMetadataDate } from '../metadata';

const HISTORY_PAGE_SIZE = 6;
const { t, locale } = useI18n();
const games = ref([]);
const loading = ref(true);
const error = ref('');
const deletingId = ref(null);
const health = ref(null);
const historyQuery = ref('');
const historicalLimit = ref(HISTORY_PAGE_SIZE);
const showScrollTop = ref(false);
const SCROLL_TOP_THRESHOLD = 420;

const activeGames = computed(() => games.value.filter((game) => game.state === 'active'));
const finishedGames = computed(() => games.value.filter((game) => game.state === 'finished'));
const historicalGames = computed(() => games.value.filter((game) => game.state === 'historical'));
const healthCompactText = computed(() => {
    const data = health.value;
    if (!data) return '';
    return t('health.compact', {
        engine: data.engine_available ? '✓' : '✕',
        ai: data.llm_available ? '✓' : '✕',
        vision: data.vision_available ? '✓' : '✕',
    });
});

function normalizeSearch(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function searchText(game) {
    const meta = game.metadata || {};
    return normalizeSearch(
        [
            game.title,
            game.source,
            sourceLabel(game.source),
            game.result,
            meta.white,
            meta.black,
            meta.event,
            meta.site,
            meta.opening,
            meta.eco,
            meta.date,
            meta.year,
        ]
            .filter(Boolean)
            .join(' '),
    );
}

const filteredHistoricalGames = computed(() => {
    const query = normalizeSearch(historyQuery.value);
    if (!query) return historicalGames.value;
    return historicalGames.value.filter((game) => searchText(game).includes(query));
});
const visibleHistoricalGames = computed(() =>
    filteredHistoricalGames.value.slice(0, historicalLimit.value),
);
const remainingHistorical = computed(() =>
    Math.max(0, filteredHistoricalGames.value.length - historicalLimit.value),
);

watch(historyQuery, () => {
    historicalLimit.value = HISTORY_PAGE_SIZE;
});

function sourceLabel(source) {
    if (source === 'manual') return t('games.sourceManual');
    if (source === 'screenshot') return t('games.sourceScreenshot');
    if (source === 'fen') return t('games.sourceFen');
    if (source === 'pgn') return t('games.sourcePgn');
    if (source === 'lichess') return t('games.sourceLichess');
    if (source === 'chesscom') return t('games.sourceChesscom');
    if (source === 'catalog') return t('games.sourceCatalog');
    return source;
}

function playersLine(game) {
    const meta = game.metadata || {};
    if (!meta.white && !meta.black) return '';
    return `${meta.white || '?'} vs ${meta.black || '?'}`;
}

function metadataLine(game) {
    const meta = game.metadata || {};
    const parts = [];
    const players = playersLine(game);
    if (players) parts.push(players);
    const date = formatMetadataDate(meta, locale.value);
    if (date) parts.push(date);
    else if (meta.year) parts.push(String(meta.year));
    return parts.join(' · ');
}

function gameDateText(game) {
    const meta = game.metadata || {};
    if (game.state === 'historical') {
        const date = formatMetadataDate(meta, locale.value);
        if (date) return date;
        if (meta.year) return String(meta.year);
    }
    return relativeTime(game.updated_at, locale);
}

function levelText(level) {
    const info = engineLevelInfo(level);
    return t('levels.short', { level: info.level, elo: info.eloLabel });
}

function movesText(count) {
    return count === 1 ? t('games.moveOne', { count }) : t('games.moveMany', { count });
}

function modeLabel(game) {
    return game.mode === 'engine'
        ? t('games.modeEngine', { level: levelText(game.engine_level) })
        : t('games.modeStudy');
}

function resultLabel(result) {
    if (!result) return '';
    if (result === '1/2-1/2') return t('games.resultDraw');
    return result;
}

function resultClass(result) {
    if (result === '1/2-1/2') return 'bg-amber-500/10 text-[var(--warn)] ring-amber-500/25';
    if (result === '1-0') return 'bg-sky-500/10 text-[var(--accent)] ring-sky-500/25';
    if (result === '0-1') return 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25';
    return 'bg-[var(--surface-soft)] text-[var(--ink-muted)] ring-[var(--line)]';
}

function scrollToSection(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateScrollTop() {
    showScrollTop.value = window.scrollY > SCROLL_TOP_THRESHOLD;
}

function scrollToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showMoreHistorical() {
    historicalLimit.value += HISTORY_PAGE_SIZE;
}

async function load() {
    loading.value = true;
    error.value = '';
    try {
        const [list, healthData] = await Promise.all([api.listGames(), api.health().catch(() => null)]);
        games.value = list;
        health.value = healthData;
    } catch (e) {
        error.value = e.message;
    } finally {
        loading.value = false;
    }
}

async function removeGame(game) {
    if (!window.confirm(t('games.deleteConfirm', { title: game.title }))) return;
    deletingId.value = game.id;
    try {
        await api.deleteGame(game.id);
        games.value = games.value.filter((g) => g.id !== game.id);
    } catch (e) {
        error.value = e.message;
    } finally {
        deletingId.value = null;
    }
}

onMounted(() => {
    updateScrollTop();
    window.addEventListener('scroll', updateScrollTop, { passive: true });
    load();
});

onBeforeUnmount(() => {
    window.removeEventListener('scroll', updateScrollTop);
});
</script>

<template>
    <div>
        <section class="mb-6 flex flex-col gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
                <h1 class="text-2xl font-bold tracking-tight text-[var(--ink-strong)]">{{ t('games.title') }}</h1>
                <p class="mt-1 text-sm text-[var(--muted)]">{{ t('games.subtitle') }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <NewGameMenu :label="t('games.newGame')" />
                <RouterLink
                    to="/puzzles/daily"
                    class="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-[var(--warn)] transition hover:bg-amber-500/20"
                >
                    <Puzzle class="h-4 w-4" aria-hidden="true" />
                    {{ t('nav.puzzle') }}
                </RouterLink>
            </div>
        </section>

        <div v-if="health" class="mb-4 flex items-center sm:hidden">
            <span
                class="inline-flex min-h-9 items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--muted)]"
                :aria-label="healthCompactText"
                :title="healthCompactText"
            >
                <Cpu
                    class="h-3.5 w-3.5 shrink-0"
                    :class="health.engine_available ? 'text-[var(--ok)]' : 'text-[var(--danger)]'"
                    aria-hidden="true"
                />
                <Sparkles
                    class="h-3.5 w-3.5 shrink-0"
                    :class="health.llm_available ? 'text-[var(--accent)]' : 'text-[var(--muted-2)]'"
                    aria-hidden="true"
                />
                <ScanEye
                    class="h-3.5 w-3.5 shrink-0"
                    :class="health.vision_available ? 'text-[var(--violet)]' : 'text-[var(--muted-2)]'"
                    aria-hidden="true"
                />
                <span class="truncate">{{ healthCompactText }}</span>
            </span>
        </div>

        <div v-if="health" class="mb-5 hidden flex-wrap items-center gap-2 text-xs sm:flex">
            <span
                class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
                :class="
                    health.engine_available
                        ? 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25'
                        : 'bg-red-500/10 text-[var(--danger)] ring-red-500/25'
                "
            >
                <Cpu class="h-3 w-3" aria-hidden="true" />
                {{ health.engine_available ? t('health.engineAvailable') : t('health.engineUnavailable') }}
            </span>
            <span
                class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
                :class="
                    health.llm_available
                        ? 'bg-sky-500/10 text-[var(--accent)] ring-sky-500/25'
                        : 'bg-slate-500/10 text-[var(--muted)] ring-slate-500/25'
                "
            >
                <Sparkles class="h-3 w-3" aria-hidden="true" />
                {{ health.llm_available ? t('health.llmAvailable') : t('health.llmUnavailable') }}
            </span>
            <span
                class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
                :class="
                    health.vision_available
                        ? 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25'
                        : 'bg-slate-500/10 text-[var(--muted)] ring-slate-500/25'
                "
            >
                <ScanEye class="h-3 w-3" aria-hidden="true" />
                {{ health.vision_available ? t('health.visionAvailable') : t('health.visionUnavailable') }}
            </span>
        </div>

        <div v-if="!loading && games.length > 0" class="thin-scroll -mx-1 mb-5 flex items-center gap-2 overflow-x-auto px-1 pb-1 text-xs sm:flex-wrap sm:overflow-visible sm:pb-0">
            <button
                type="button"
                class="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--ink-muted)] transition hover:border-sky-500/40 hover:text-[var(--ink-strong)] sm:min-h-0 disabled:cursor-default disabled:opacity-55 disabled:hover:border-[var(--line)] disabled:hover:text-[var(--ink-muted)]"
                :disabled="activeGames.length === 0"
                @click="scrollToSection('active-games')"
            >
                <Play class="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                {{ t('games.sectionActive') }}
                <span class="rounded-full bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--ink-strong)]">
                    {{ activeGames.length }}
                </span>
            </button>
            <button
                type="button"
                class="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--ink-muted)] transition hover:border-emerald-500/40 hover:text-[var(--ink-strong)] sm:min-h-0 disabled:cursor-default disabled:opacity-55 disabled:hover:border-[var(--line)] disabled:hover:text-[var(--ink-muted)]"
                :disabled="finishedGames.length === 0"
                @click="scrollToSection('finished-games')"
            >
                <CircleCheck class="h-3 w-3 text-[var(--ok)]" aria-hidden="true" />
                {{ t('games.sectionFinished') }}
                <span class="rounded-full bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--ink-strong)]">
                    {{ finishedGames.length }}
                </span>
            </button>
            <button
                type="button"
                class="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--ink-muted)] transition hover:border-violet-500/40 hover:text-[var(--ink-strong)] sm:min-h-0 disabled:cursor-default disabled:opacity-55 disabled:hover:border-[var(--line)] disabled:hover:text-[var(--ink-muted)]"
                :disabled="historicalGames.length === 0"
                @click="scrollToSection('historical-games')"
            >
                <History class="h-3 w-3 text-[var(--violet)]" aria-hidden="true" />
                {{ t('games.sectionHistorical') }}
                <span class="rounded-full bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--ink-strong)]">
                    {{ historicalGames.length }}
                </span>
            </button>
        </div>

        <div
            v-if="error"
            class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-[var(--danger)]"
            role="alert"
        >
            <span>{{ error }}</span>
            <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-semibold text-[var(--danger)] transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="loading"
                @click="load"
            >
                <RefreshCw class="h-3.5 w-3.5" aria-hidden="true" />
                {{ t('common.retry') }}
            </button>
        </div>

        <div v-if="loading" class="py-16 text-center text-sm text-[var(--muted)]">{{ t('games.loading') }}</div>

        <div v-else-if="games.length === 0" class="rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-6 py-16 text-center">
            <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--surface-soft)] text-[var(--muted)]">
                <ChessPawn class="h-8 w-8" :stroke-width="1.6" aria-hidden="true" />
            </div>
            <h2 class="mt-4 text-lg font-semibold text-[var(--ink-strong)]">{{ t('games.emptyTitle') }}</h2>
            <p class="mx-auto mt-1 max-w-md text-sm text-[var(--muted)]">{{ t('games.emptyDescription') }}</p>
            <div class="mt-5 flex flex-wrap justify-center gap-3">
                <RouterLink
                    to="/games/new"
                    class="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-400"
                >
                    <Plus class="h-4 w-4" aria-hidden="true" />
                    {{ t('games.createGame') }}
                </RouterLink>
            </div>
        </div>

        <template v-else>
            <section v-if="activeGames.length" id="active-games" class="mb-8 scroll-mt-4">
                <div class="mb-3 flex flex-wrap items-end justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/10 text-[var(--accent)] ring-1 ring-inset ring-sky-500/25">
                            <Play class="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h2 class="text-base font-bold text-[var(--ink-strong)]">{{ t('games.sectionActive') }}</h2>
                        <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                            {{ activeGames.length }}
                        </span>
                    </div>
                    <span class="text-xs text-[var(--muted-2)]">{{ t('games.sectionActiveHelp') }}</span>
                </div>

                <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <article
                        v-for="game in activeGames"
                        :key="game.id"
                        class="group relative rounded-2xl border border-sky-500/30 bg-[var(--surface)] p-4 shadow-lg transition hover:border-sky-500/60 focus-within:ring-2 focus-within:ring-sky-500/60 focus-within:ring-offset-2 focus-within:ring-offset-[var(--surface)]"
                    >
                        <div class="flex items-start justify-between gap-3">
                            <div class="min-w-0">
                                <h3 class="line-clamp-2 font-semibold text-[var(--ink-strong)] group-hover:text-[var(--accent)]">
                                    <RouterLink
                                        :to="{ name: 'game', params: { id: game.id } }"
                                        class="after:absolute after:inset-0 focus:outline-none"
                                    >
                                        {{ game.title }}
                                    </RouterLink>
                                </h3>
                                <p v-if="metadataLine(game)" class="mt-1 truncate text-[11px] text-[var(--muted)]">
                                    {{ metadataLine(game) }}
                                </p>
                            </div>
                            <button
                                type="button"
                                class="relative z-10 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--muted-2)] transition hover:bg-red-500/10 hover:text-[var(--danger)] sm:h-8 sm:w-8 disabled:cursor-not-allowed disabled:opacity-50"
                                :disabled="deletingId === game.id"
                                :aria-label="t('games.deleteAria', { title: game.title })"
                                :title="t('common.delete')"
                                @click.stop="removeGame(game)"
                            >
                                <LoaderCircle
                                    v-if="deletingId === game.id"
                                    class="h-3.5 w-3.5 animate-spin"
                                    aria-hidden="true"
                                />
                                <Trash2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        </div>

                        <div class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                                class="rounded-full px-2 py-0.5 font-medium ring-1 ring-inset"
                                :class="
                                    game.mode === 'engine'
                                        ? 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25'
                                        : 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25'
                                "
                            >
                                {{ modeLabel(game) }}
                            </span>
                            <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                                {{ sourceLabel(game.source) }}
                            </span>
                            <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                                {{ movesText(game.move_count) }}
                            </span>
                        </div>

                        <div class="mt-4 flex items-center justify-between text-xs text-[var(--muted-2)]">
                            <span class="inline-flex items-center gap-1">
                                <Clock class="h-3 w-3" aria-hidden="true" />
                                {{ gameDateText(game) }}
                            </span>
                            <span class="inline-flex items-center gap-1 font-semibold text-[var(--accent)] transition group-hover:text-[var(--accent)]">
                                {{ t('games.continue') }}
                                <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                        </div>
                    </article>
                </div>
            </section>

            <section v-if="finishedGames.length" id="finished-games" class="mb-8 scroll-mt-4">
                <div class="mb-3 flex flex-wrap items-end justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-[var(--ok)] ring-1 ring-inset ring-emerald-500/25">
                            <CircleCheck class="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h2 class="text-base font-bold text-[var(--ink-strong)]">{{ t('games.sectionFinished') }}</h2>
                        <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                            {{ finishedGames.length }}
                        </span>
                    </div>
                    <span class="text-xs text-[var(--muted-2)]">{{ t('games.sectionFinishedHelp') }}</span>
                </div>

                <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <article
                        v-for="game in finishedGames"
                        :key="game.id"
                        class="group relative rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-lg transition hover:border-sky-500/40 hover:bg-[var(--surface)] focus-within:ring-2 focus-within:ring-sky-500/60 focus-within:ring-offset-2 focus-within:ring-offset-[var(--surface)]"
                    >
                        <div class="flex items-start justify-between gap-3">
                            <div class="min-w-0">
                                <h3 class="line-clamp-2 font-semibold text-[var(--ink-strong)] group-hover:text-[var(--accent)]">
                                    <RouterLink
                                        :to="{ name: 'game', params: { id: game.id } }"
                                        class="after:absolute after:inset-0 focus:outline-none"
                                    >
                                        {{ game.title }}
                                    </RouterLink>
                                </h3>
                                <p v-if="metadataLine(game)" class="mt-1 truncate text-[11px] text-[var(--muted)]">
                                    {{ metadataLine(game) }}
                                </p>
                            </div>
                            <button
                                type="button"
                                class="relative z-10 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--muted-2)] transition hover:bg-red-500/10 hover:text-[var(--danger)] sm:h-8 sm:w-8 disabled:cursor-not-allowed disabled:opacity-50"
                                :disabled="deletingId === game.id"
                                :aria-label="t('games.deleteAria', { title: game.title })"
                                :title="t('common.delete')"
                                @click.stop="removeGame(game)"
                            >
                                <LoaderCircle
                                    v-if="deletingId === game.id"
                                    class="h-3.5 w-3.5 animate-spin"
                                    aria-hidden="true"
                                />
                                <Trash2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        </div>

                        <div class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                                v-if="game.result"
                                class="rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset"
                                :class="resultClass(game.result)"
                            >
                                {{ resultLabel(game.result) }}
                            </span>
                            <span
                                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ring-1 ring-inset"
                                :class="
                                    game.has_analysis
                                        ? 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25'
                                        : 'bg-[var(--surface-soft)] text-[var(--muted)] ring-[var(--line)]'
                                "
                            >
                                <ChartColumn v-if="game.has_analysis" class="h-3 w-3" aria-hidden="true" />
                                <CircleDashed v-else class="h-3 w-3" aria-hidden="true" />
                                {{ game.has_analysis ? t('games.analysisDone') : t('games.analysisMissing') }}
                            </span>
                            <span
                                class="rounded-full px-2 py-0.5 font-medium ring-1 ring-inset"
                                :class="
                                    game.mode === 'engine'
                                        ? 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25'
                                        : 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25'
                                "
                            >
                                {{ modeLabel(game) }}
                            </span>
                            <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                                {{ sourceLabel(game.source) }}
                            </span>
                            <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                                {{ movesText(game.move_count) }}
                            </span>
                        </div>

                        <div class="mt-4 flex items-center justify-between text-xs text-[var(--muted-2)]">
                            <span class="inline-flex items-center gap-1">
                                <Clock class="h-3 w-3" aria-hidden="true" />
                                {{ gameDateText(game) }}
                            </span>
                            <span class="inline-flex items-center gap-1 font-medium text-[var(--accent)] transition group-hover:text-[var(--accent)]">
                                {{ game.has_analysis ? t('games.review') : t('games.open') }}
                                <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                        </div>
                    </article>
                </div>
            </section>

            <section v-if="historicalGames.length" id="historical-games" class="scroll-mt-4">
                <div class="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/10 text-[var(--violet)] ring-1 ring-inset ring-violet-500/25">
                            <History class="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                            <div class="flex items-center gap-2">
                                <h2 class="text-base font-bold text-[var(--ink-strong)]">{{ t('games.sectionHistorical') }}</h2>
                                <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                                    {{ historicalGames.length }}
                                </span>
                            </div>
                            <p class="mt-0.5 text-xs text-[var(--muted-2)]">{{ t('games.sectionHistoricalHelp') }}</p>
                        </div>
                    </div>
                    <label class="relative block w-full sm:w-64">
                        <span class="sr-only">{{ t('games.searchHistorical') }}</span>
                        <Search
                            class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted-2)]"
                            aria-hidden="true"
                        />
                        <input
                            v-model="historyQuery"
                            type="search"
                            :placeholder="t('games.searchHistorical')"
                            class="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm text-[var(--ink-strong)] placeholder:text-[var(--muted-2)] focus:border-sky-500/50 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                        />
                    </label>
                </div>

                <p
                    v-if="filteredHistoricalGames.length === 0"
                    class="rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-4 py-8 text-center text-sm text-[var(--muted)]"
                >
                    {{ t('games.historicalNoResults') }}
                </p>

                <div
                    v-else
                    class="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-lg"
                >
                    <article
                        v-for="game in visibleHistoricalGames"
                        :key="game.id"
                        class="group relative flex flex-col gap-3 border-b border-[var(--line-soft)] p-4 transition last:border-b-0 hover:bg-[var(--surface-soft)] sm:flex-row sm:items-center sm:justify-between"
                    >
                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                                <h3 class="truncate text-sm font-semibold text-[var(--ink-strong)] group-hover:text-[var(--accent)]">
                                    <RouterLink
                                        :to="{ name: 'game', params: { id: game.id } }"
                                        class="after:absolute after:inset-0 focus:outline-none"
                                    >
                                        {{ game.title }}
                                    </RouterLink>
                                </h3>
                                <span
                                    v-if="game.result"
                                    class="rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset"
                                    :class="resultClass(game.result)"
                                >
                                    {{ resultLabel(game.result) }}
                                </span>
                            </div>
                            <p v-if="playersLine(game)" class="mt-1 truncate text-[11px] text-[var(--muted)]">
                                {{ playersLine(game) }}
                            </p>
                            <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span
                                    class="rounded-full px-2 py-0.5 font-medium ring-1 ring-inset"
                                    :class="
                                        game.mode === 'engine'
                                            ? 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25'
                                            : 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25'
                                    "
                                >
                                    {{ modeLabel(game) }}
                                </span>
                                <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                                    {{ sourceLabel(game.source) }}
                                </span>
                                <span class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]">
                                    {{ movesText(game.move_count) }}
                                </span>
                            </div>
                        </div>

                        <div class="flex shrink-0 items-center justify-between gap-3 text-xs text-[var(--muted-2)] sm:justify-end">
                            <span class="inline-flex items-center gap-1">
                                <Clock class="h-3 w-3" aria-hidden="true" />
                                {{ gameDateText(game) }}
                            </span>
                            <span class="inline-flex items-center gap-1 font-medium text-[var(--accent)] transition group-hover:text-[var(--accent)]">
                                {{ t('games.open') }}
                                <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <button
                                type="button"
                                class="relative z-10 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--muted-2)] transition hover:bg-red-500/10 hover:text-[var(--danger)] sm:h-8 sm:w-8 disabled:cursor-not-allowed disabled:opacity-50"
                                :disabled="deletingId === game.id"
                                :aria-label="t('games.deleteAria', { title: game.title })"
                                :title="t('common.delete')"
                                @click.stop="removeGame(game)"
                            >
                                <LoaderCircle
                                    v-if="deletingId === game.id"
                                    class="h-3.5 w-3.5 animate-spin"
                                    aria-hidden="true"
                                />
                                <Trash2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        </div>
                    </article>
                </div>

                <div v-if="remainingHistorical > 0" class="mt-3 flex justify-center">
                    <button
                        type="button"
                        class="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-muted)] transition hover:border-sky-500/40 hover:text-[var(--ink-strong)]"
                        @click="showMoreHistorical"
                    >
                        {{ t('games.showMore', { count: remainingHistorical }) }}
                    </button>
                </div>
            </section>
        </template>

        <Transition
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="translate-y-2 opacity-0"
            enter-to-class="translate-y-0 opacity-100"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="translate-y-0 opacity-100"
            leave-to-class="translate-y-2 opacity-0"
        >
            <button
                v-if="showScrollTop"
                type="button"
                class="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-4 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--line-strong)] bg-[var(--surface-2)] text-[var(--ink-strong)] shadow-xl transition hover:border-sky-500/50 hover:bg-[var(--surface-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60 sm:bottom-6 sm:right-6"
                :aria-label="t('common.backToTop')"
                :title="t('common.backToTop')"
                @click="scrollToTop"
            >
                <ArrowUp class="h-5 w-5" aria-hidden="true" />
            </button>
        </Transition>
    </div>
</template>
