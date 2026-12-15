<script setup>
import { onMounted, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api } from '../api';
import { engineLevelShortLabel, relativeTime } from '../chessUtils';

const router = useRouter();
const games = ref([]);
const loading = ref(true);
const error = ref('');
const deletingId = ref(null);
const health = ref(null);

const sourceLabels = { manual: 'Manual', screenshot: 'Captura', fen: 'FEN' };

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
    if (!window.confirm(`¿Eliminar "${game.title}"? Las jugadas y el chat se borran para siempre.`)) return;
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

function openGame(game) {
    router.push({ name: 'game', params: { id: game.id } });
}

onMounted(load);
</script>

<template>
    <div>
        <section class="mb-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-xl sm:flex-row sm:items-center sm:justify-between">
            <div>
                <h1 class="text-2xl font-bold tracking-tight text-white">Tus partidas</h1>
                <p class="mt-1 text-sm text-slate-400">
                    Creá una partida desde cero, importá una captura o abrí una guardada para seguir aprendiendo.
                </p>
            </div>
            <div class="flex flex-wrap gap-2">
                <RouterLink
                    to="/importar"
                    class="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-white/10"
                >
                    Importar captura
                </RouterLink>
                <RouterLink
                    to="/partidas/nueva"
                    class="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
                >
                    Nueva partida
                </RouterLink>
            </div>
        </section>

        <div v-if="health" class="mb-5 flex flex-wrap items-center gap-2 text-xs">
            <span
                class="rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
                :class="
                    health.engine_available
                        ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25'
                        : 'bg-red-500/10 text-red-300 ring-red-500/25'
                "
            >
                {{ health.engine_available ? 'Stockfish disponible' : 'Stockfish no disponible' }}
            </span>
            <span
                class="rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
                :class="
                    health.llm_available
                        ? 'bg-sky-500/10 text-sky-300 ring-sky-500/25'
                        : 'bg-slate-500/10 text-slate-400 ring-slate-500/25'
                "
            >
                {{ health.llm_available ? 'Tutor IA conectado' : 'Tutor IA sin configurar (modo motor)' }}
            </span>
            <span
                class="rounded-full px-2.5 py-1 font-medium ring-1 ring-inset"
                :class="
                    health.vision_available
                        ? 'bg-violet-500/10 text-violet-300 ring-violet-500/25'
                        : 'bg-slate-500/10 text-slate-400 ring-slate-500/25'
                "
            >
                {{ health.vision_available ? 'Visión para capturas activa' : 'Reconocimiento de capturas sin configurar' }}
            </span>
        </div>

        <div v-if="error" class="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {{ error }}
        </div>

        <div v-if="loading" class="py-16 text-center text-sm text-slate-400">Cargando partidas…</div>

        <div v-else-if="games.length === 0" class="rounded-2xl border border-dashed border-white/15 bg-slate-900/30 px-6 py-16 text-center">
            <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-3xl">♟</div>
            <h2 class="mt-4 text-lg font-semibold text-white">Todavía no hay partidas</h2>
            <p class="mx-auto mt-1 max-w-md text-sm text-slate-400">
                Empezá desde la posición inicial, pegá un FEN o importá una captura de pantalla de tu partida.
            </p>
            <div class="mt-5 flex flex-wrap justify-center gap-3">
                <RouterLink
                    to="/partidas/nueva"
                    class="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-400"
                >
                    Crear partida
                </RouterLink>
                <RouterLink
                    to="/importar"
                    class="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:bg-white/10"
                >
                    Importar captura
                </RouterLink>
            </div>
        </div>

        <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article
                v-for="game in games"
                :key="game.id"
                class="group cursor-pointer rounded-2xl border border-white/10 bg-slate-900/50 p-4 shadow-lg transition hover:border-sky-500/40 hover:bg-slate-900"
                @click="openGame(game)"
            >
                <div class="flex items-start justify-between gap-3">
                    <h2 class="line-clamp-2 font-semibold text-white group-hover:text-sky-300">{{ game.title }}</h2>
                    <button
                        type="button"
                        class="rounded-lg px-2 py-1 text-xs text-slate-500 transition hover:bg-red-500/10 hover:text-red-300"
                        :disabled="deletingId === game.id"
                        @click.stop="removeGame(game)"
                    >
                        Eliminar
                    </button>
                </div>

                <div class="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                        class="rounded-full px-2 py-0.5 font-medium ring-1 ring-inset"
                        :class="
                            game.mode === 'engine'
                                ? 'bg-violet-500/10 text-violet-300 ring-violet-500/25'
                                : 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25'
                        "
                    >
                        {{ game.mode === 'engine' ? `Contra Stockfish · ${engineLevelShortLabel(game.engine_level)}` : 'Estudio' }}
                    </span>
                    <span class="rounded-full bg-white/5 px-2 py-0.5 text-slate-300 ring-1 ring-inset ring-white/10">
                        {{ sourceLabels[game.source] || game.source }}
                    </span>
                    <span class="rounded-full bg-white/5 px-2 py-0.5 text-slate-300 ring-1 ring-inset ring-white/10">
                        {{ game.move_count }} {{ game.move_count === 1 ? 'jugada' : 'jugadas' }}
                    </span>
                </div>

                <div class="mt-4 flex items-center justify-between text-xs text-slate-500">
                    <span>{{ relativeTime(game.updated_at) }}</span>
                    <span class="font-medium text-sky-400 transition group-hover:text-sky-300">Abrir →</span>
                </div>
            </article>
        </div>
    </div>
</template>
