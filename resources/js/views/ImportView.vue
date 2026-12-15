<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { api } from '../api';
import { START_FEN, engineLevelInfo, normalizeFenInput } from '../chessUtils';
import SetupBoard from '../components/SetupBoard.vue';

const router = useRouter();

const health = ref(null);
const file = ref(null);
const previewUrl = ref('');
const dragOver = ref(false);
const recognizing = ref(false);
const result = ref(null);
const error = ref('');
const warning = ref('');
const fenInput = ref(START_FEN);
const creating = ref(false);
const detectedBottom = ref(null);

const form = reactive({
    title: '',
    orientation: 'white',
    sideToMove: 'auto',
    mode: 'study',
    engineLevel: 5,
});

const normalizedFen = computed(() => normalizeFenInput(fenInput.value));
const boardFen = computed(() => fenInput.value.trim() || START_FEN);
const currentTurn = computed(() => {
    const parts = fenInput.value.trim().split(/\s+/);
    return parts[1] === 'b' ? 'b' : 'w';
});

function onBoardUpdate(value) {
    fenInput.value = value;
}

function setTurn(turn) {
    const raw = fenInput.value.trim();
    const parts = raw ? raw.split(/\s+/) : START_FEN.split(' ');
    if (parts.length === 1) parts.push(turn, '-', '-', '0', '1');
    else if (parts.length === 2) parts.push('-', '-', '0', '1');
    else if (parts.length === 3) parts.push('-', '0', '1');
    else if (parts.length === 4) parts.push('0', '1');
    else if (parts.length === 5) parts.push('1');
    parts[1] = turn;
    fenInput.value = parts.slice(0, 6).join(' ');
}

const visionAvailable = computed(() => !health.value || health.value.vision_available !== false);

const levelInfo = computed(() => engineLevelInfo(form.engineLevel));

onMounted(async () => {
    try {
        health.value = await api.health();
    } catch {
        health.value = null;
    }
});

function readFileAsDataUrl(input) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(input);
    });
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('No se pudo cargar la imagen.'));
        img.src = src;
    });
}

async function prepareImage(inputFile) {
    const maxDim = 1800;
    try {
        const dataUrl = await readFileAsDataUrl(inputFile);
        const img = await loadImage(dataUrl);
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
        return blob || inputFile;
    } catch {
        return inputFile;
    }
}

function selectFile(inputFile) {
    if (!inputFile) return;
    if (!inputFile.type.startsWith('image/')) {
        error.value = 'El archivo debe ser una imagen (PNG, JPG o WebP).';
        return;
    }
    error.value = '';
    warning.value = '';
    result.value = null;
    file.value = inputFile;
    detectedBottom.value = null;
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = URL.createObjectURL(inputFile);
    if (!form.title.value) {
        form.title.value = 'Partida importada';
    }
}

function onFileChange(event) {
    selectFile(event.target.files?.[0] || null);
    event.target.value = '';
}

function onDrop(event) {
    dragOver.value = false;
    selectFile(event.dataTransfer?.files?.[0] || null);
}

async function recognize() {
    if (!file.value || recognizing.value) return;
    error.value = '';
    warning.value = '';
    result.value = null;
    if (!visionAvailable.value) {
        error.value = 'El reconocimiento automático con IA no está configurado. Podés pegar el FEN manualmente abajo.';
        return;
    }
    recognizing.value = true;
    try {
        const blob = await prepareImage(file.value);
        const fd = new FormData();
        fd.append('image', blob, 'screenshot.jpg');
        fd.append('bottom_color', form.orientation);
        if (form.sideToMove !== 'auto') fd.append('side_to_move', form.sideToMove);

        const res = await api.importScreenshot(fd);
        result.value = res;
        if (res.fen) {
            fenInput.value = res.fen;
        } else if (res.raw_fen) {
            fenInput.value = res.raw_fen;
        }
        if (res.bottom_color === 'white' || res.bottom_color === 'black') {
            detectedBottom.value = res.bottom_color;
            form.orientation = res.bottom_color;
        }
        if (!res.valid) {
            warning.value = res.error || 'La IA no pudo reconocer una posición válida. Corregí el FEN manualmente.';
        }
    } catch (e) {
        error.value = e.message;
    } finally {
        recognizing.value = false;
    }
}

async function createGame() {
    error.value = '';
    if (!normalizedFen.value) {
        error.value = 'La posición (FEN) no es válida. Revisá que tenga 8 filas y exactamente un rey por bando.';
        return;
    }
    creating.value = true;
    try {
        const game = await api.createGame({
            title: form.title,
            source: file.value ? 'screenshot' : 'fen',
            initial_fen: normalizedFen.value,
            orientation: form.orientation,
            mode: form.mode,
            engine_level: form.mode === 'engine' ? form.engineLevel : 5,
        });
        router.push({ name: 'game', params: { id: game.id } });
    } catch (e) {
        error.value = e.message;
    } finally {
        creating.value = false;
    }
}
</script>

<template>
    <div>
        <div class="mb-5 flex flex-wrap items-center gap-3">
            <RouterLink to="/partidas" class="text-sm text-slate-400 transition hover:text-white">← Partidas</RouterLink>
            <h1 class="text-2xl font-bold tracking-tight text-white">Importar captura</h1>
        </div>

        <div v-if="error" class="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {{ error }}
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div class="flex flex-col gap-5">
                <section class="rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-xl">
                    <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-300">1. Subí una captura del tablero</h2>

                    <div
                        v-if="!visionAvailable"
                        class="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
                    >
                        El reconocimiento con IA no está configurado en el servidor (faltan LLM_BASE_URL / LLM_API_KEY con visión).
                        Igual podés crear la partida pegando un FEN manualmente en el paso 2.
                    </div>

                    <label
                        class="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition"
                        :class="
                            dragOver
                                ? 'border-sky-400 bg-sky-500/10'
                                : 'border-white/15 bg-slate-950/40 hover:border-sky-500/50 hover:bg-slate-950/70'
                        "
                        @dragover.prevent="dragOver = true"
                        @dragleave.prevent="dragOver = false"
                        @drop.prevent="onDrop"
                    >
                        <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="onFileChange" />
                        <template v-if="previewUrl">
                            <img :src="previewUrl" alt="Captura seleccionada" class="max-h-56 w-auto rounded-lg shadow-lg" />
                            <span class="mt-3 text-xs text-slate-400">
                                {{ file?.name }} · clic o arrastrá otra imagen para cambiarla
                            </span>
                        </template>
                        <template v-else>
                            <span class="text-3xl">🖼️</span>
                            <span class="mt-2 text-sm font-medium text-slate-200">Arrastrá la captura acá o hacé clic para elegirla</span>
                            <span class="mt-1 text-xs text-slate-500">PNG, JPG o WebP · hasta 10 MB</span>
                        </template>
                    </label>

                    <div class="mt-4 grid gap-3 sm:grid-cols-2">
                        <label class="block">
                            <span class="text-xs font-medium text-slate-300">¿Qué lado está abajo en la imagen?</span>
                            <select
                                v-model="form.orientation"
                                class="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-sky-500/60 focus:outline-none"
                            >
                                <option value="white">Blancas</option>
                                <option value="black">Negras</option>
                            </select>
                        </label>
                        <label class="block">
                            <span class="text-xs font-medium text-slate-300">¿Quién mueve? (pista para la IA)</span>
                            <select
                                v-model="form.sideToMove"
                                class="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-sky-500/60 focus:outline-none"
                            >
                                <option value="auto">Detectar automáticamente</option>
                                <option value="w">Blancas</option>
                                <option value="b">Negras</option>
                            </select>
                        </label>
                    </div>

                    <button
                        type="button"
                        :disabled="!file || recognizing || !visionAvailable"
                        class="mt-4 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                        @click="recognize"
                    >
                        <span
                            v-if="recognizing"
                            class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                        ></span>
                        {{ recognizing ? 'Reconociendo posición…' : 'Reconocer posición con IA' }}
                    </button>

                    <div v-if="result" class="mt-4 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2.5 text-xs">
                        <div class="flex flex-wrap items-center gap-2">
                            <span
                                class="rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset"
                                :class="
                                    result.valid
                                        ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25'
                                        : 'bg-amber-500/10 text-amber-300 ring-amber-500/25'
                                "
                            >
                                {{ result.valid ? 'Posición reconocida' : 'Revisar posición' }}
                            </span>
                            <span v-if="result.confidence !== null" class="text-slate-400">
                                Confianza: {{ Math.round(result.confidence * 100) }}%
                            </span>
                            <span v-if="detectedBottom" class="text-slate-400">
                                Lado inferior detectado: {{ detectedBottom === 'white' ? 'blancas' : 'negras' }}
                            </span>
                        </div>
                        <p v-if="result.notes" class="mt-1.5 text-slate-300">{{ result.notes }}</p>
                        <p v-if="warning" class="mt-1.5 text-amber-300">{{ warning }}</p>
                    </div>
                </section>

                <section class="rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-xl">
                    <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-300">2. Revisá la posición y creá la partida</h2>

                    <label class="mt-3 block">
                        <span class="flex items-center justify-between text-xs font-medium text-slate-300">
                            <span>Posición (FEN)</span>
                            <span v-if="fenInput.trim() && normalizedFen" class="text-emerald-300">válido</span>
                            <span v-else-if="fenInput.trim() && !normalizedFen" class="text-red-300">inválido</span>
                        </span>
                        <textarea
                            v-model="fenInput"
                            rows="2"
                            spellcheck="false"
                            placeholder="Podés pegar acá un FEN si preferís cargarlo a mano"
                            class="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500/60 focus:outline-none"
                        ></textarea>
                        <p v-if="fenInput.trim() && !normalizedFen" class="mt-1 text-xs text-red-300">
                            FEN inválido: revisá que tenga 8 filas y exactamente un rey por bando.
                        </p>
                        <p v-else-if="normalizedFen" class="mt-1 text-xs text-emerald-300">
                            Posición válida. Podés seguir editándola en el tablero de la derecha.
                        </p>
                    </label>

                    <div class="mt-4 grid gap-3 sm:grid-cols-2">
                        <label class="block sm:col-span-2">
                            <span class="text-xs font-medium text-slate-300">Título</span>
                            <input
                                v-model="form.title"
                                type="text"
                                maxlength="120"
                                placeholder="Partida importada"
                                class="mt-1 w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500/60 focus:outline-none"
                            />
                        </label>
                    </div>

                    <div class="mt-4">
                        <span class="text-xs font-medium text-slate-300">Modo</span>
                        <div class="mt-1.5 grid gap-2 sm:grid-cols-2">
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2 text-left text-sm transition"
                                :class="
                                    form.mode === 'study'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                                "
                                @click="form.mode = 'study'"
                            >
                                <span class="block font-semibold">Estudio / análisis</span>
                                <span class="mt-0.5 block text-xs text-slate-400">Analizá y mové ambos bandos</span>
                            </button>
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2 text-left text-sm transition"
                                :class="
                                    form.mode === 'engine'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-white'
                                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/5'
                                "
                                @click="form.mode = 'engine'"
                            >
                                <span class="block font-semibold">Contra Stockfish</span>
                                <span class="mt-0.5 block text-xs text-slate-400">Seguí la partida jugando contra el motor</span>
                            </button>
                        </div>
                    </div>

                    <label v-if="form.mode === 'engine'" class="mt-4 block">
                        <span class="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-300">
                            <span>Nivel de Stockfish</span>
                            <span class="text-sky-300">
                                {{ levelInfo.label }} · nivel {{ form.engineLevel }} · ≈ {{ levelInfo.eloLabel }} Elo
                            </span>
                        </span>
                        <input v-model.number="form.engineLevel" type="range" min="0" max="20" step="1" class="mt-2 w-full accent-sky-500" />
                        <span class="mt-1 block text-xs text-slate-500">
                            Nivel 0 = muy principiante · Nivel 20 = máxima fuerza · Elo estimado orientativo
                        </span>
                    </label>

                    <div class="mt-5 flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            :disabled="creating || !normalizedFen"
                            class="rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                            @click="createGame"
                        >
                            {{ creating ? 'Creando…' : 'Crear partida' }}
                        </button>
                        <RouterLink to="/partidas" class="text-sm text-slate-400 transition hover:text-white">Cancelar</RouterLink>
                    </div>
                </section>
            </div>

            <aside class="lg:sticky lg:top-20 lg:self-start">
                <div class="rounded-2xl border border-white/10 bg-slate-900/50 p-4 shadow-xl">
                    <div class="mb-3 flex items-center justify-between text-xs text-slate-400">
                        <span>Armá o revisá la posición</span>
                        <span>Tablero editable</span>
                    </div>
                    <SetupBoard :fen="boardFen" :orientation="form.orientation" @update:fen="onBoardUpdate" />

                    <div class="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-xs">
                        <span class="text-slate-400">Mueven:</span>
                        <div class="inline-flex overflow-hidden rounded-lg border border-white/10">
                            <button
                                type="button"
                                class="px-2.5 py-1 font-medium transition"
                                :class="
                                    currentTurn === 'w'
                                        ? 'bg-sky-500/25 text-sky-200'
                                        : 'text-slate-300 hover:bg-white/5'
                                "
                                @click="setTurn('w')"
                            >
                                Blancas
                            </button>
                            <button
                                type="button"
                                class="px-2.5 py-1 font-medium transition"
                                :class="
                                    currentTurn === 'b'
                                        ? 'bg-sky-500/25 text-sky-200'
                                        : 'text-slate-300 hover:bg-white/5'
                                "
                                @click="setTurn('b')"
                            >
                                Negras
                            </button>
                        </div>
                    </div>

                    <p class="mt-3 text-xs text-slate-500">
                        Movés las piezas libremente: arrastralas o hacé clic en una y luego en la casilla destino. Con la
                        paleta agregás piezas y con «Quitar» las borrás. Si usás la IA, la posición reconocida se carga
                        acá y podés corregirla antes de crear la partida.
                    </p>
                </div>
            </aside>
        </div>
    </div>
</template>
