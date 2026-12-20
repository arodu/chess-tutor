<script setup>
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import {
    ArrowRight,
    ChessPawn,
    Cpu,
    LoaderCircle,
    Plus,
    Puzzle,
    RefreshCw,
    ScanEye,
    Sparkles,
    Trash2,
} from '@lucide/vue';
import NewGameMenu from '../components/NewGameMenu.vue';
import { api } from '../api';
import { engineLevelInfo, relativeTime } from '../chessUtils';
import { formatMetadataDate } from '../metadata';

const { t, locale } = useI18n();
const games = ref([]);
const loading = ref(true);
const error = ref('');
const deletingId = ref(null);
const health = ref(null);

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

function metadataLine(game) {
    const meta = game.metadata || {};
    const parts = [];
    if (meta.white || meta.black) {
        parts.push(`${meta.white || '?'} vs ${meta.black || '?'}`);
    }
    const date = formatMetadataDate(meta, locale.value);
    if (date) parts.push(date);
    else if (meta.year) parts.push(String(meta.year));
    return parts.join(' · ');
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

onMounted(load);
</script>

<template>
    <div>
        <section class="mb-6 flex flex-col gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h1 class="text-2xl font-bold tracking-tight text-[var(--ink-strong)]">{{ t('games.title') }}</h1>
                <p class="mt-1 text-sm text-[var(--muted)]">{{ t('games.subtitle') }}</p>
            </div>
            <div class="flex flex-wrap gap-2">
                <RouterLink
                    to="/puzzles/daily"
                    class="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-[var(--warn)] transition hover:bg-amber-500/20"
                >
                    <Puzzle class="h-4 w-4" aria-hidden="true" />
                    {{ t('nav.puzzle') }}
                </RouterLink>
                <NewGameMenu :label="t('games.newGame')" />
            </div>
        </section>

        <div v-if="health" class="mb-5 flex flex-wrap items-center gap-2 text-xs">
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

        <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article
                v-for="game in games"
                :key="game.id"
                class="group relative rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-lg transition hover:border-sky-500/40 hover:bg-[var(--surface)] focus-within:ring-2 focus-within:ring-sky-500/60 focus-within:ring-offset-2 focus-within:ring-offset-[var(--surface)]"
            >
                <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                        <h2 class="line-clamp-2 font-semibold text-[var(--ink-strong)] group-hover:text-[var(--accent)]">
                            <RouterLink
                                :to="{ name: 'game', params: { id: game.id } }"
                                class="after:absolute after:inset-0 focus:outline-none"
                            >
                                {{ game.title }}
                            </RouterLink>
                        </h2>
                        <p v-if="metadataLine(game)" class="mt-1 truncate text-[11px] text-[var(--muted)]">
                            {{ metadataLine(game) }}
                        </p>
                    </div>
                    <button
                        type="button"
                        class="relative z-10 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--muted-2)] transition hover:bg-red-500/10 hover:text-[var(--danger)] disabled:cursor-not-allowed disabled:opacity-50"
                        :disabled="deletingId === game.id"
                        :aria-label="t('games.deleteAria', { title: game.title })"
                        @click.stop="removeGame(game)"
                    >
                        <LoaderCircle
                            v-if="deletingId === game.id"
                            class="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                        />
                        <Trash2 v-else class="h-3.5 w-3.5" aria-hidden="true" />
                        {{ t('common.delete') }}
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
                    <span>{{ relativeTime(game.updated_at, locale) }}</span>
                    <span class="inline-flex items-center gap-1 font-medium text-[var(--accent)] transition group-hover:text-[var(--accent)]">
                        {{ t('games.open') }}
                        <ArrowRight class="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                </div>
            </article>
        </div>
    </div>
</template>
