<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { api } from '../api';
import { START_FEN, engineLevelInfo, normalizeFenInput } from '../chessUtils';
import { settings } from '../settings';
import SetupBoard from '../components/SetupBoard.vue';

const router = useRouter();
const route = useRoute();
const { t } = useI18n();

const source = ref(route.query.source === 'import' ? 'import' : 'initial');
const title = ref('');
const fenInput = ref(START_FEN);
const orientation = ref('white');
const mode = ref('study');
const engineLevel = ref(settings.defaultEngineLevel);
const sideToMove = ref('auto');
const error = ref('');
const warning = ref('');
const saving = ref(false);
const health = ref(null);

const file = ref(null);
const previewUrl = ref('');
const dragOver = ref(false);
const recognizing = ref(false);
const result = ref(null);
const detectedBottom = ref(null);

const normalizedFen = computed(() => normalizeFenInput(fenInput.value));
const boardFen = computed(() => fenInput.value.trim() || START_FEN);
const currentTurn = computed(() => {
    const parts = fenInput.value.trim().split(/\s+/);
    return parts[1] === 'b' ? 'b' : 'w';
});
const visionAvailable = computed(() => !health.value || health.value.vision_available !== false);
const levelInfo = computed(() => engineLevelInfo(engineLevel.value));
const levelLabel = computed(() =>
    t('levels.full', {
        band: t(`levels.bands.${levelInfo.value.bandKey}`),
        level: levelInfo.value.level,
        elo: levelInfo.value.eloLabel,
    }),
);

async function loadHealth() {
    try {
        health.value = await api.health();
    } catch {
        health.value = null;
    }
}

onMounted(loadHealth);
watch(() => settings.llmApiKey, loadHealth);

function selectSource(next) {
    source.value = next;
    error.value = '';
    warning.value = '';
    if (next === 'initial') {
        fenInput.value = START_FEN;
    }
}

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

function readFileAsDataUrl(input) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(t('newGame.readImageError')));
        reader.readAsDataURL(input);
    });
}

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(t('newGame.loadImageError')));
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
        error.value = t('newGame.notImage');
        return;
    }
    error.value = '';
    warning.value = '';
    result.value = null;
    file.value = inputFile;
    detectedBottom.value = null;
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = URL.createObjectURL(inputFile);
    if (!title.value.trim()) {
        title.value = t('newGame.titleFileDefault');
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
        error.value = t('newGame.aiNotConfigured');
        return;
    }
    recognizing.value = true;
    try {
        const blob = await prepareImage(file.value);
        const fd = new FormData();
        fd.append('image', blob, 'screenshot.jpg');
        fd.append('bottom_color', orientation.value);
        if (sideToMove.value !== 'auto') fd.append('side_to_move', sideToMove.value);

        const res = await api.importScreenshot(fd);
        result.value = res;
        if (res.fen) {
            fenInput.value = res.fen;
        } else if (res.raw_fen) {
            fenInput.value = res.raw_fen;
        }
        if (res.bottom_color === 'white' || res.bottom_color === 'black') {
            detectedBottom.value = res.bottom_color;
            orientation.value = res.bottom_color;
        }
        if (!res.valid) {
            warning.value = res.error || t('newGame.errorRecognition');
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
        error.value = t('newGame.errorFen');
        return;
    }
    saving.value = true;
    try {
        const gameSource =
            source.value === 'import'
                ? file.value
                    ? 'screenshot'
                    : 'fen'
                : source.value === 'fen'
                  ? 'fen'
                  : 'manual';
        const game = await api.createGame({
            title: title.value,
            source: gameSource,
            initial_fen: normalizedFen.value,
            orientation: orientation.value,
            mode: mode.value,
            engine_level: mode.value === 'engine' ? engineLevel.value : 5,
        });
        router.push({ name: 'game', params: { id: game.id } });
    } catch (e) {
        error.value = e.message;
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <div>
        <div class="mb-5 flex flex-wrap items-center gap-3">
            <RouterLink to="/games" class="text-sm text-[var(--muted)] transition hover:text-[var(--ink-strong)]">
                {{ t('common.backToGames') }}
            </RouterLink>
            <h1 class="text-2xl font-bold tracking-tight text-[var(--ink-strong)]">{{ t('newGame.title') }}</h1>
        </div>

        <div v-if="error" class="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-[var(--danger)]">
            {{ error }}
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div class="flex flex-col gap-5">
                <section v-if="source === 'import'" class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl">
                    <h2 class="text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                        {{ t('newGame.uploadTitle') }}
                    </h2>

                    <div
                        v-if="!visionAvailable"
                        class="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-[var(--warn)]"
                    >
                        {{ t('newGame.visionUnavailable') }}
                    </div>

                    <label
                        class="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition"
                        :class="
                            dragOver
                                ? 'border-sky-400 bg-sky-500/10'
                                : 'border-[var(--line-strong)] bg-[var(--surface-inset)] hover:border-sky-500/50 hover:bg-[var(--surface-inset)]'
                        "
                        @dragover.prevent="dragOver = true"
                        @dragleave.prevent="dragOver = false"
                        @drop.prevent="onDrop"
                    >
                        <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="onFileChange" />
                        <template v-if="previewUrl">
                            <img :src="previewUrl" alt="Selected screenshot" class="max-h-56 w-auto rounded-lg shadow-lg" />
                            <span class="mt-3 text-xs text-[var(--muted)]">
                                {{ t('newGame.changeImage', { name: file?.name || '' }) }}
                            </span>
                        </template>
                        <template v-else>
                            <span class="text-3xl">🖼️</span>
                            <span class="mt-2 text-sm font-medium text-[var(--ink)]">{{ t('newGame.dropPrompt') }}</span>
                            <span class="mt-1 text-xs text-[var(--muted-2)]">{{ t('newGame.fileTypes') }}</span>
                        </template>
                    </label>

                    <div class="mt-4 grid gap-3 sm:grid-cols-2">
                        <label class="block">
                            <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.sideToMove') }}</span>
                            <select
                                v-model="sideToMove"
                                class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                            >
                                <option value="auto">{{ t('newGame.autoDetect') }}</option>
                                <option value="w">{{ t('common.white') }}</option>
                                <option value="b">{{ t('common.black') }}</option>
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
                        {{ recognizing ? t('newGame.recognizing') : t('newGame.recognize') }}
                    </button>

                    <div v-if="result" class="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2.5 text-xs">
                        <div class="flex flex-wrap items-center gap-2">
                            <span
                                class="rounded-full px-2 py-0.5 font-semibold ring-1 ring-inset"
                                :class="
                                    result.valid
                                        ? 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25'
                                        : 'bg-amber-500/10 text-[var(--warn)] ring-amber-500/25'
                                "
                            >
                                {{ result.valid ? t('newGame.recognized') : t('newGame.reviewPosition') }}
                            </span>
                            <span v-if="result.confidence !== null" class="text-[var(--muted)]">
                                {{ t('newGame.confidence', { value: Math.round(result.confidence * 100) }) }}
                            </span>
                            <span v-if="detectedBottom" class="text-[var(--muted)]">
                                {{ t('newGame.bottomDetected', {
                                    side: detectedBottom === 'white' ? t('common.white') : t('common.black'),
                                }) }}
                            </span>
                        </div>
                        <p v-if="result.notes" class="mt-1.5 text-[var(--ink-muted)]">{{ result.notes }}</p>
                        <p v-if="warning" class="mt-1.5 text-[var(--warn)]">{{ warning }}</p>
                    </div>
                </section>

                <form class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl" @submit.prevent="createGame">
                    <label class="block">
                        <span class="text-sm font-medium text-[var(--ink-muted)]">{{ t('newGame.fieldTitle') }}</span>
                        <input
                            v-model="title"
                            type="text"
                            maxlength="120"
                            :placeholder="t('newGame.titlePlaceholder')"
                            class="mt-1.5 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                        />
                    </label>

                    <fieldset class="mt-5">
                        <legend class="text-sm font-medium text-[var(--ink-muted)]">{{ t('newGame.source') }}</legend>
                        <div class="mt-2 grid gap-2 sm:grid-cols-3">
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                                :class="
                                    source === 'initial'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectSource('initial')"
                            >
                                <span class="block font-semibold">{{ t('newGame.initialPosition') }}</span>
                                <span class="mt-0.5 block text-xs text-[var(--muted)]">{{ t('newGame.initialPositionHelp') }}</span>
                            </button>
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                                :class="
                                    source === 'fen'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectSource('fen')"
                            >
                                <span class="block font-semibold">{{ t('newGame.customFen') }}</span>
                                <span class="mt-0.5 block text-xs text-[var(--muted)]">{{ t('newGame.customFenHelp') }}</span>
                            </button>
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                                :class="
                                    source === 'import'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectSource('import')"
                            >
                                <span class="block font-semibold">{{ t('newGame.importScreenshot') }}</span>
                                <span class="mt-0.5 block text-xs text-[var(--muted)]">{{ t('newGame.importScreenshotHelp') }}</span>
                            </button>
                        </div>
                    </fieldset>

                    <div class="mt-5">
                        <label class="block">
                            <span class="flex items-center justify-between text-xs font-medium text-[var(--ink-muted)]">
                                <span>{{ t('newGame.positionFen') }}</span>
                                <span v-if="fenInput.trim() && normalizedFen" class="text-[var(--ok)]">{{ t('newGame.valid') }}</span>
                                <span v-else-if="fenInput.trim() && !normalizedFen" class="text-[var(--danger)]">{{ t('newGame.invalid') }}</span>
                            </span>
                            <textarea
                                v-model="fenInput"
                                rows="2"
                                spellcheck="false"
                                :placeholder="t('newGame.fenPlaceholder')"
                                class="mt-1.5 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 font-mono text-xs text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                            ></textarea>
                            <p v-if="fenInput.trim() && !normalizedFen" class="mt-1 text-xs text-[var(--danger)]">
                                {{ t('newGame.fenInvalidDetail') }}
                            </p>
                            <p v-else-if="normalizedFen" class="mt-1 text-xs text-[var(--ok)]">
                                {{ t('newGame.fenValidHint') }}
                            </p>
                        </label>

                        <div class="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-xs">
                            <span class="text-[var(--muted)]">{{ t('newGame.movesSide') }}</span>
                            <div class="inline-flex overflow-hidden rounded-lg border border-[var(--line)]">
                                <button
                                    type="button"
                                    class="px-2.5 py-1 font-medium transition"
                                    :class="
                                        currentTurn === 'w'
                                            ? 'bg-sky-500/25 text-[var(--accent)]'
                                            : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                    "
                                    @click="setTurn('w')"
                                >
                                    {{ t('common.white') }}
                                </button>
                                <button
                                    type="button"
                                    class="px-2.5 py-1 font-medium transition"
                                    :class="
                                        currentTurn === 'b'
                                            ? 'bg-sky-500/25 text-[var(--accent)]'
                                            : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                    "
                                    @click="setTurn('b')"
                                >
                                    {{ t('common.black') }}
                                </button>
                            </div>
                        </div>
                    </div>

                    <fieldset class="mt-5">
                        <legend class="text-sm font-medium text-[var(--ink-muted)]">{{ t('newGame.mode') }}</legend>
                        <div class="mt-2 grid gap-2 sm:grid-cols-2">
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                                :class="
                                    mode === 'study'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="mode = 'study'"
                            >
                                <span class="block font-semibold">{{ t('newGame.modeStudy') }}</span>
                                <span class="mt-0.5 block text-xs text-[var(--muted)]">{{ t('newGame.modeStudyHelp') }}</span>
                            </button>
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2.5 text-left text-sm transition"
                                :class="
                                    mode === 'engine'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="mode = 'engine'"
                            >
                                <span class="block font-semibold">{{ t('newGame.modeEngine') }}</span>
                                <span class="mt-0.5 block text-xs text-[var(--muted)]">{{ t('newGame.modeEngineHelp') }}</span>
                            </button>
                        </div>
                    </fieldset>

                    <fieldset class="mt-5">
                        <legend class="text-sm font-medium text-[var(--ink-muted)]">
                            {{ source === 'import' ? t('newGame.orientationHelp') : t('newGame.yourColor') }}
                        </legend>
                        <div class="mt-2 grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2 text-sm font-medium transition"
                                :class="
                                    orientation === 'white'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="orientation = 'white'"
                            >
                                ♔ {{ t('common.white') }}
                            </button>
                            <button
                                type="button"
                                class="rounded-xl border px-3 py-2 text-sm font-medium transition"
                                :class="
                                    orientation === 'black'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="orientation = 'black'"
                            >
                                ♚ {{ t('common.black') }}
                            </button>
                        </div>
                    </fieldset>

                    <label v-if="mode === 'engine'" class="mt-5 block">
                        <span class="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[var(--ink-muted)]">
                            <span>{{ t('newGame.engineLevel') }}</span>
                            <span class="text-[var(--accent)]">{{ levelLabel }}</span>
                        </span>
                        <input
                            v-model.number="engineLevel"
                            type="range"
                            min="0"
                            max="20"
                            step="1"
                            class="mt-2 w-full accent-sky-500"
                        />
                        <span class="mt-1 block text-xs text-[var(--muted-2)]">{{ t('levels.eloHint') }}</span>
                    </label>

                    <div class="mt-6 flex flex-wrap items-center gap-3">
                        <button
                            type="submit"
                            :disabled="saving || !normalizedFen"
                            class="rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {{ saving ? t('newGame.creating') : t('newGame.create') }}
                        </button>
                        <RouterLink to="/games" class="text-sm text-[var(--muted)] transition hover:text-[var(--ink-strong)]">
                            {{ t('newGame.cancel') }}
                        </RouterLink>
                    </div>
                </form>
            </div>

            <aside class="lg:sticky lg:top-20 lg:self-start">
                <div class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl">
                    <div class="mb-3 flex items-center justify-between text-xs text-[var(--muted)]">
                        <span>{{ t('newGame.boardPanelTitle') }}</span>
                        <span>{{ t('newGame.boardPanelSubtitle') }}</span>
                    </div>
                    <SetupBoard :fen="boardFen" :orientation="orientation" @update:fen="onBoardUpdate" />
                    <p class="mt-3 text-xs text-[var(--muted-2)]">{{ t('newGame.boardHint') }}</p>
                </div>
            </aside>
        </div>
    </div>
</template>
