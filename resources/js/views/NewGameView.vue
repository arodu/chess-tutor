<script setup>
import { computed, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api } from '../api';
import { START_FEN, engineLevelInfo, normalizeFenInput } from '../chessUtils';
import ChessBoard from '../components/ChessBoard.vue';

const router = useRouter();

const form = reactive({
    title: '',
    useCustomFen: false,
    fenInput: '',
    orientation: 'white',
    mode: 'study',
    engineLevel: 5,
});

const error = ref('');
const saving = ref(false);

const normalizedFen = computed(() => {
    if (!form.useCustomFen) return START_FEN;
    return normalizeFenInput(form.fenInput);
});

const previewFen = computed(() => normalizedFen.value || START_FEN);

const levelInfo = computed(() => engineLevelInfo(form.engineLevel));

async function createGame() {
    error.value = '';
    if (form.useCustomFen && !normalizedFen.value) {
        error.value = 'El FEN no es válido. Revisá la posición.';
        return;
    }
    saving.value = true;
    try {
        const game = await api.createGame({
            title: form.title,
            source: form.useCustomFen ? 'fen' : 'manual',
            initial_fen: normalizedFen.value,
            orientation: form.orientation,
            mode: form.mode,
            engine_level: form.mode === 'engine' ? form.engineLevel : 5,
        });
        router.push({ name: 'game', params: { id: game.id } });
    } catch (e) {
        error.value = e.message;
    } finally {
        saving.value = false;
    }
}

function useStartPosition() {
    form.useCustomFen = false;
}

function useCustomPosition() {
    form.useCustomFen = true;
}
</script>

<template>
    <div>
        <div class="mb-5 flex items-center gap-3">
            <RouterLink to="/partidas" class="text-sm text-slate-400 transition hover:text-white">← Partidas</RouterLink>
            <h1 class="text-2xl font-bold tracking-tight text-white">Nueva partida</h1>
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <form class="rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-xl" @submit.prevent="createGame">
                <div v-if="error" class="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                    {{ error }}
                </div>

                <label class="block">
                    <span class="text-sm font-medium text-slate-300">Título</span>
                    <input
                        v-model="form.title"
                        type="text"
                        maxlength="120"
                        placeholder="Mi partida de estudio"
                        class="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none"
                    />
                </label>

                <fieldset class="mt-5">
                    <legend class="text-sm font-medium text-slate-300">Posición inicial</legend>
                    <div class="mt-2 grid gap-2 sm:grid-cols-2">
                        <button
                            type="button"
                            class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                            :class="
                                !form.useCustomFen
                                    ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                            "
                            @click="useStartPosition"
                        >
                            <span class="block font-semibold">Posición inicial</span>
                            <span class="mt-0.5 block text-xs text-slate-400">Partida desde el principio</span>
                        </button>
                        <button
                            type="button"
                            class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                            :class="
                                form.useCustomFen
                                    ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                            "
                            @click="useCustomPosition"
                        >
                            <span class="block font-semibold">FEN personalizado</span>
                            <span class="mt-0.5 block text-xs text-slate-400">Retomá una posición puntual</span>
                        </button>
                    </div>

                    <div v-if="form.useCustomFen" class="mt-3">
                        <textarea
                            v-model="form.fenInput"
                            rows="2"
                            spellcheck="false"
                            placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
                            class="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500/60 focus:outline-none"
                        ></textarea>
                        <p v-if="form.fenInput.trim() && !normalizedFen" class="mt-1 text-xs text-red-300">
                            FEN inválido. Debe tener 8 filas de piezas y el turno (w/b).
                        </p>
                        <p v-else-if="normalizedFen" class="mt-1 text-xs text-emerald-300">FEN válido.</p>
                    </div>
                </fieldset>

                <fieldset class="mt-5">
                    <legend class="text-sm font-medium text-slate-300">Modo</legend>
                    <div class="mt-2 grid gap-2 sm:grid-cols-2">
                        <button
                            type="button"
                            class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                            :class="
                                form.mode === 'study'
                                    ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                            "
                            @click="form.mode = 'study'"
                        >
                            <span class="block font-semibold">Estudio / análisis</span>
                            <span class="mt-0.5 block text-xs text-slate-400">Movés ambos bandos y consultás al tutor</span>
                        </button>
                        <button
                            type="button"
                            class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                            :class="
                                form.mode === 'engine'
                                    ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                            "
                            @click="form.mode = 'engine'"
                        >
                            <span class="block font-semibold">Contra Stockfish</span>
                            <span class="mt-0.5 block text-xs text-slate-400">Jugás tu color y el motor responde</span>
                        </button>
                    </div>
                </fieldset>

                <fieldset class="mt-5">
                    <legend class="text-sm font-medium text-slate-300">Tu color (lado inferior del tablero)</legend>
                    <div class="mt-2 grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            class="rounded-xl border px-3 py-2 text-sm font-medium transition"
                            :class="
                                form.orientation === 'white'
                                    ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                            "
                            @click="form.orientation = 'white'"
                        >
                            ♔ Blancas
                        </button>
                        <button
                            type="button"
                            class="rounded-xl border px-3 py-2 text-sm font-medium transition"
                            :class="
                                form.orientation === 'black'
                                    ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                            "
                            @click="form.orientation = 'black'"
                        >
                            ♚ Negras
                        </button>
                    </div>
                </fieldset>

                <label v-if="form.mode === 'engine'" class="mt-5 block">
                    <span class="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-300">
                        <span>Nivel de Stockfish</span>
                        <span class="text-sky-300">
                            {{ levelInfo.label }} · nivel {{ form.engineLevel }} · ≈ {{ levelInfo.eloLabel }} Elo
                        </span>
                    </span>
                    <input
                        v-model.number="form.engineLevel"
                        type="range"
                        min="0"
                        max="20"
                        step="1"
                        class="mt-2 w-full accent-sky-500"
                    />
                    <span class="mt-1 block text-xs text-slate-500">
                        Nivel 0 = muy principiante · Nivel 20 = máxima fuerza · Elo estimado orientativo
                    </span>
                </label>

                <div class="mt-6 flex flex-wrap items-center gap-3">
                    <button
                        type="submit"
                        :disabled="saving || (form.useCustomFen && !normalizedFen)"
                        class="rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {{ saving ? 'Creando…' : 'Crear partida' }}
                    </button>
                    <RouterLink to="/partidas" class="text-sm text-slate-400 transition hover:text-white">Cancelar</RouterLink>
                </div>
            </form>

            <aside class="lg:sticky lg:top-20 lg:self-start">
                <div class="rounded-2xl border border-white/10 bg-slate-900/50 p-4 shadow-xl">
                    <div class="mb-3 flex items-center justify-between text-xs text-slate-400">
                        <span>Vista previa</span>
                        <span>{{ form.orientation === 'white' ? 'Blancas abajo' : 'Negras abajo' }}</span>
                    </div>
                    <ChessBoard :fen="previewFen" :orientation="form.orientation" movable="none" />
                </div>
            </aside>
        </div>
    </div>
</template>
