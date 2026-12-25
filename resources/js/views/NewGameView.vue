<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { Chess } from 'chess.js';
import {
    ArrowLeft,
    Camera,
    ChessKing,
    ChevronDown,
    Download,
    ImagePlus,
    LoaderCircle,
    Plus,
    ScanText,
    Search,
    Upload,
    X,
} from '@lucide/vue';
import { api } from '../api';
import { START_FEN, engineLevelInfo, normalizeFenInput } from '../chessUtils';
import { settings } from '../settings';
import { playSound, unlockAudio } from '../sounds';
import {
    formatMetadataDate,
    mergeMetadata,
    metadataFromPgnHeaders,
    pgnTitleFromMetadata,
} from '../metadata';
import SetupBoard from '../components/SetupBoard.vue';
import ChessBoard from '../components/ChessBoard.vue';
import { setPendingGame } from '../gamePrefetch';

const router = useRouter();
const route = useRoute();
const { t, locale } = useI18n();

const initialSource = ['initial', 'fen', 'import', 'pgn'].includes(route.query.source)
    ? route.query.source
    : 'initial';
const source = ref(initialSource);
const title = ref('');
const fenInput = ref(START_FEN);
const orientation = ref('white');
const mode = ref('study');
const engineLevel = ref(settings.defaultEngineLevel);
const sideToMove = ref('auto');
const showAdvanced = ref(false);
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

const pgnInput = ref('');
const parsedPgn = ref(null);
const autoPgnTitle = ref('');

const remotePlatform = ref('lichess');
const remoteMode = ref('user');
const remoteUsername = ref('');
const remoteCount = ref(5);
const remoteYear = ref(new Date().getFullYear());
const remoteMonth = ref(new Date().getMonth() + 1);
const remoteGameInput = ref('');
const remoteLoading = ref(false);
const remoteError = ref('');
const remoteGames = ref([]);
const selectedRemoteIndex = ref(null);

const catalogQuery = ref('');
const catalogYear = ref('');
const catalogResult = ref('');
const catalogItems = ref([]);
const catalogTotal = ref(0);
const catalogLoading = ref(false);
const catalogError = ref('');
const catalogSelectedId = ref(null);
const catalogSelectedTitle = ref('');
const catalogLimit = 8;

const monthOptions = computed(() =>
    Array.from({ length: 12 }, (_, index) => ({
        value: index + 1,
        label: new Intl.DateTimeFormat(locale.value, { month: 'long' }).format(
            new Date(2024, index, 1),
        ),
    })),
);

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

onMounted(() => {
    loadHealth();
    searchCatalog(false);
});
watch(remotePlatform, (next) => {
    if (next === 'chesscom' && remoteMode.value === 'game') remoteMode.value = 'user';
    resetRemoteResults();
});

function selectSource(next) {
    source.value = next;
    error.value = '';
    warning.value = '';
    if (next === 'initial') {
        fenInput.value = START_FEN;
    }
    if (next === 'pgn') {
        mode.value = 'study';
    }
}

function clearPgnSelection() {
    parsedPgn.value = null;
    selectedRemoteIndex.value = null;
    catalogSelectedId.value = null;
    catalogSelectedTitle.value = '';
}

function resetRemoteResults() {
    remoteGames.value = [];
    selectedRemoteIndex.value = null;
    remoteError.value = '';
}

function parsePgn(text = pgnInput.value, extraMetadata = null) {
    error.value = '';
    warning.value = '';
    const raw = String(text ?? '').trim();
    if (!raw) {
        parsedPgn.value = null;
        error.value = t('newGame.pgnInvalid');
        return false;
    }
    try {
        const chess = new Chess();
        chess.loadPgn(raw);
        const headers = chess.header();
        const history = chess.history({ verbose: true });
        if (!history.length) {
            parsedPgn.value = null;
            error.value = t('newGame.pgnNoMoves');
            return false;
        }
        const initialFen =
            history[0].before ||
            (headers.FEN ? normalizeFenInput(headers.FEN) : null) ||
            START_FEN;
        const finalFen = chess.fen();
        const moves = history.map((move, index) => ({
            uid: `pgn-${Date.now()}-${index}`,
            san: move.san,
            uci: `${move.from}${move.to}${move.promotion || ''}`,
            from: move.from,
            to: move.to,
            promotion: move.promotion || null,
            description: null,
            color: move.color,
            fen_after: move.after,
        }));
        const metadata = mergeMetadata(metadataFromPgnHeaders(headers), extraMetadata);
        parsedPgn.value = { initialFen, finalFen, moves, raw, headers, metadata };
        fenInput.value = initialFen;
        const suggestedTitle = pgnTitleFromMetadata(metadata, t('newGame.pgnTitleDefault'));
        if (!title.value.trim() || title.value === autoPgnTitle.value) {
            title.value = suggestedTitle;
        }
        autoPgnTitle.value = suggestedTitle;
        return true;
    } catch {
        parsedPgn.value = null;
        error.value = t('newGame.pgnInvalid');
        return false;
    }
}

async function onPgnFileChange(event) {
    const inputFile = event.target.files?.[0] || null;
    event.target.value = '';
    if (!inputFile) return;
    try {
        const text = await inputFile.text();
        clearPgnSelection();
        pgnInput.value = text;
        parsePgn(text);
    } catch {
        error.value = t('newGame.readPgnError');
    }
}

function metadataSubtitle(metadata = {}) {
    const parts = [];
    if (metadata.event) parts.push(metadata.event);
    const date = formatMetadataDate(metadata, locale.value);
    if (date) parts.push(date);
    if (metadata.result) parts.push(metadata.result);
    if (metadata.opening) parts.push(metadata.opening);
    return parts.join(' · ');
}

function metadataPlayers(metadata = {}) {
    return pgnTitleFromMetadata(metadata, t('newGame.pgnTitleDefault'));
}

async function loadRemoteGames() {
    remoteError.value = '';
    if (remotePlatform.value === 'chesscom' && remoteMode.value === 'game') {
        remoteError.value = t('newGame.remoteChessComUrlHint');
        return;
    }
    remoteLoading.value = true;
    remoteGames.value = [];
    selectedRemoteIndex.value = null;
    try {
        const payload =
            remoteMode.value === 'game'
                ? {
                      platform: remotePlatform.value,
                      mode: 'game',
                      input: remoteGameInput.value.trim(),
                  }
                : {
                      platform: remotePlatform.value,
                      mode: 'user',
                      username: remoteUsername.value.trim(),
                      count: Number(remoteCount.value) || 5,
                      ...(remotePlatform.value === 'chesscom'
                          ? {
                                year: Number(remoteYear.value),
                                month: Number(remoteMonth.value),
                            }
                          : {}),
                  };
        const res = await api.importRemoteGames(payload);
        remoteGames.value = Array.isArray(res.games) ? res.games : [];
        if (remoteGames.value.length) selectRemoteGame(0);
    } catch (e) {
        remoteError.value = e.message;
    } finally {
        remoteLoading.value = false;
    }
}

function selectRemoteGame(index) {
    const game = remoteGames.value[index];
    if (!game) return;
    selectedRemoteIndex.value = index;
    catalogSelectedId.value = null;
    catalogSelectedTitle.value = '';
    pgnInput.value = game.pgn;
    error.value = '';
    parsePgn(game.pgn, game.metadata || null);
}

async function searchCatalog(append = false) {
    catalogError.value = '';
    catalogLoading.value = true;
    try {
        const res = await api.searchCatalog({
            q: catalogQuery.value.trim(),
            year: catalogYear.value ? String(catalogYear.value).trim() : undefined,
            result: catalogResult.value || undefined,
            limit: catalogLimit,
            offset: append ? catalogItems.value.length : 0,
        });
        const items = Array.isArray(res.items) ? res.items : [];
        catalogItems.value = append ? [...catalogItems.value, ...items] : items;
        catalogTotal.value = Number(res.total ?? catalogItems.value.length);
    } catch (e) {
        catalogError.value = e.message;
        if (!append) {
            catalogItems.value = [];
            catalogTotal.value = 0;
        }
    } finally {
        catalogLoading.value = false;
    }
}

async function selectCatalogGame(item) {
    catalogError.value = '';
    try {
        const detail = await api.getCatalogGame(item.id);
        catalogSelectedId.value = detail.id;
        catalogSelectedTitle.value = detail.title || item.title || '';
        selectedRemoteIndex.value = null;
        pgnInput.value = detail.pgn;
        const extraMetadata = mergeMetadata(detail.metadata || {}, {
            platform: 'catalog',
            sourceName: detail.source,
            url: detail.metadata?.url || detail.source_url || null,
        });
        error.value = '';
        parsePgn(detail.pgn, extraMetadata);
    } catch (e) {
        catalogError.value = e.message;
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
    if (source.value === 'pgn') {
        if (!parsedPgn.value && !parsePgn(pgnInput.value)) return;
    } else if (!normalizedFen.value) {
        error.value = t('newGame.errorFen');
        return;
    }
    saving.value = true;
    if (settings.soundEnabled) unlockAudio();
    try {
        const pgnMetadata = parsedPgn.value?.metadata || {};
        let pgnSource = 'pgn';
        if (catalogSelectedId.value || pgnMetadata.platform === 'catalog') pgnSource = 'catalog';
        else if (pgnMetadata.platform === 'lichess') pgnSource = 'lichess';
        else if (pgnMetadata.platform === 'chesscom') pgnSource = 'chesscom';
        const payload =
            source.value === 'pgn'
                ? {
                      title: title.value,
                      source: pgnSource,
                      initial_fen: parsedPgn.value.initialFen,
                      fen: parsedPgn.value.finalFen,
                      moves: parsedPgn.value.moves,
                      pgn: parsedPgn.value.raw,
                      metadata: pgnMetadata,
                      orientation: orientation.value,
                      mode: mode.value,
                      engine_level: mode.value === 'engine' ? engineLevel.value : 5,
                  }
                : {
                      title: title.value,
                      source:
                          source.value === 'import'
                              ? file.value
                                  ? 'screenshot'
                                  : 'fen'
                              : source.value === 'fen'
                                ? 'fen'
                                : 'manual',
                      initial_fen: normalizedFen.value,
                      orientation: orientation.value,
                      mode: mode.value,
                      engine_level: mode.value === 'engine' ? engineLevel.value : 5,
                  };
        const game = await api.createGame(payload);
        setPendingGame({ ...game, messages: [] });
        if (settings.soundEnabled) playSound('newGame');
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
            <RouterLink
                to="/games"
                class="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] transition hover:text-[var(--ink-strong)]"
            >
                <ArrowLeft class="h-4 w-4" aria-hidden="true" />
                {{ t('common.backToGames') }}
            </RouterLink>
            <h1 class="text-2xl font-bold tracking-tight text-[var(--ink-strong)]">{{ t('newGame.title') }}</h1>
        </div>

        <div v-if="error" class="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-[var(--danger)]">
            {{ error }}
        </div>

        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div class="flex flex-col gap-5">
                <form class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl sm:p-5" @submit.prevent="createGame">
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
                        <div class="mt-2 grid gap-2 sm:grid-cols-2">
                            <button
                                type="button"
                                class="min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition sm:py-2.5"
                                :class="
                                    source === 'initial'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectSource('initial')"
                            >
                                <span class="block font-semibold">{{ t('newGame.initialPosition') }}</span>
                                <span class="mt-0.5 hidden text-xs text-[var(--muted)] sm:block">{{ t('newGame.initialPositionHelp') }}</span>
                            </button>
                            <button
                                type="button"
                                class="min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition sm:py-2.5"
                                :class="
                                    source === 'fen'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectSource('fen')"
                            >
                                <span class="block font-semibold">{{ t('newGame.customFen') }}</span>
                                <span class="mt-0.5 hidden text-xs text-[var(--muted)] sm:block">{{ t('newGame.customFenHelp') }}</span>
                            </button>
                            <button
                                type="button"
                                class="min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition sm:py-2.5"
                                :class="
                                    source === 'import'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectSource('import')"
                            >
                                <span class="block font-semibold">{{ t('newGame.importScreenshot') }}</span>
                                <span class="mt-0.5 hidden text-xs text-[var(--muted)] sm:block">{{ t('newGame.importScreenshotHelp') }}</span>
                            </button>
                            <button
                                type="button"
                                class="min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition sm:py-2.5"
                                :class="
                                    source === 'pgn'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectSource('pgn')"
                            >
                                <span class="block font-semibold">{{ t('newGame.pgn') }}</span>
                                <span class="mt-0.5 hidden text-xs text-[var(--muted)] sm:block">{{ t('newGame.pgnHelp') }}</span>
                            </button>
                        </div>
                    </fieldset>

                <section v-if="source === 'import'" class="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-4">
                    <h2 class="text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                        {{ t('newGame.uploadTitle') }}
                    </h2>

                    <div
                        v-if="!visionAvailable"
                        class="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-[var(--warn)]"
                    >
                        {{ t('newGame.visionUnavailable') }}
                    </div>

                    <div class="mt-3 grid grid-cols-2 gap-2 sm:hidden">
                        <label
                            class="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                        >
                            <Camera class="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                capture="environment"
                                class="sr-only"
                                @change="onFileChange"
                            />
                            {{ t('newGame.takePhoto') }}
                        </label>
                        <label
                            class="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                        >
                            <ImagePlus class="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                class="sr-only"
                                @change="onFileChange"
                            />
                            {{ t('newGame.chooseImage') }}
                        </label>
                    </div>

                    <label
                        class="mt-3 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-4 text-center transition focus-within:ring-2 focus-within:ring-sky-500/60 sm:py-6"
                        :class="[
                            dragOver
                                ? 'border-sky-400 bg-sky-500/10'
                                : 'border-[var(--line-strong)] bg-[var(--surface-inset)] hover:border-sky-500/50 hover:bg-[var(--surface-inset)]',
                            previewUrl ? 'flex' : 'hidden sm:flex',
                        ]"
                        @dragover.prevent="dragOver = true"
                        @dragleave.prevent="dragOver = false"
                        @drop.prevent="onDrop"
                    >
                        <input type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" @change="onFileChange" />
                        <template v-if="previewUrl">
                            <img
                                :src="previewUrl"
                                :alt="t('newGame.screenshotPreviewAlt', { name: file?.name || '' })"
                                class="max-h-40 w-auto rounded-lg shadow-lg sm:max-h-56"
                            />
                            <span class="mt-3 text-xs text-[var(--muted)]">
                                {{ t('newGame.changeImage', { name: file?.name || '' }) }}
                            </span>
                        </template>
                        <template v-else>
                            <ImagePlus class="h-10 w-10 text-[var(--muted-2)]" :stroke-width="1.5" aria-hidden="true" />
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
                        <LoaderCircle
                            v-if="recognizing"
                            class="h-4 w-4 animate-spin"
                            aria-hidden="true"
                        />
                        <ScanText v-else class="h-4 w-4" aria-hidden="true" />
                        {{ recognizing ? t('newGame.recognizing') : t('newGame.recognize') }}
                    </button>

                    <div
                        v-if="result"
                        class="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2.5 text-xs"
                        role="status"
                    >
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


                <section v-if="source === 'pgn'" class="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-4">
                    <h2 class="text-sm font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                        {{ t('newGame.pgnSectionTitle') }}
                    </h2>
                    <label class="mt-3 block">
                        <textarea
                            v-model="pgnInput"
                            rows="8"
                            spellcheck="false"
                            :placeholder="t('newGame.pgnPlaceholder')"
                            class="thin-scroll w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 font-mono text-xs text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                            @input="clearPgnSelection"
                        ></textarea>
                    </label>
                    <div class="mt-3 flex flex-wrap items-center gap-2">
                        <label
                            class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)] focus-within:ring-2 focus-within:ring-sky-500/60"
                        >
                            <input type="file" accept=".pgn,text/plain" class="sr-only" @change="onPgnFileChange" />
                            <Upload class="h-4 w-4" aria-hidden="true" />
                            {{ t('newGame.uploadPgn') }}
                        </label>
                        <button
                            type="button"
                            class="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
                            @click="parsePgn(pgnInput)"
                        >
                            {{ t('newGame.loadPgn') }}
                        </button>
                    </div>
                    <div
                        v-if="parsedPgn"
                        class="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2.5 text-xs"
                        role="status"
                    >
                        <span class="rounded-full bg-emerald-500/10 px-2 py-0.5 font-semibold text-[var(--ok)] ring-1 ring-inset ring-emerald-500/25">
                            {{ t('newGame.pgnLoaded', { count: parsedPgn.moves.length }) }}
                        </span>
                        <p v-if="catalogSelectedId" class="mt-1.5 text-[var(--accent)]">
                            {{ t('newGame.catalogSelected', { title: catalogSelectedTitle }) }}
                        </p>
                        <p class="mt-1.5 text-[var(--muted)]">{{ t('newGame.pgnImportHint') }}</p>
                    </div>

                    <div class="mt-5 border-t border-[var(--line)] pt-5">
                        <h3 class="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                            {{ t('newGame.remoteTitle') }}
                        </h3>
                        <p class="mt-1 text-xs text-[var(--muted)]">{{ t('newGame.remoteHelp') }}</p>
                        <div class="mt-3 grid gap-3 sm:grid-cols-2">
                            <label class="block">
                                <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.remotePlatform') }}</span>
                                <select
                                    v-model="remotePlatform"
                                    class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                                >
                                    <option value="lichess">Lichess</option>
                                    <option value="chesscom">Chess.com</option>
                                </select>
                            </label>
                            <label class="block">
                                <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.remoteMode') }}</span>
                                <select
                                    v-model="remoteMode"
                                    class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                                    @change="resetRemoteResults"
                                >
                                    <option value="user">{{ t('newGame.remoteModeUser') }}</option>
                                    <option value="game" :disabled="remotePlatform === 'chesscom'">
                                        {{ t('newGame.remoteModeGame') }}
                                    </option>
                                </select>
                            </label>
                        </div>

                        <div
                            v-if="remoteMode === 'user'"
                            class="mt-3 grid gap-3"
                            :class="remotePlatform === 'lichess' ? 'sm:grid-cols-3' : 'sm:grid-cols-4'"
                        >
                            <label class="block" :class="remotePlatform === 'lichess' ? 'sm:col-span-2' : 'sm:col-span-2'">
                                <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.remoteUsername') }}</span>
                                <input
                                    v-model.trim="remoteUsername"
                                    type="text"
                                    maxlength="50"
                                    autocomplete="off"
                                    spellcheck="false"
                                    class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                                    @keydown.enter.prevent="loadRemoteGames"
                                />
                            </label>
                            <label v-if="remotePlatform === 'lichess'" class="block">
                                <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.remoteCount') }}</span>
                                <input
                                    v-model.number="remoteCount"
                                    type="number"
                                    min="1"
                                    max="20"
                                    class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                                />
                            </label>
                            <template v-else>
                                <label class="block">
                                    <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.remoteYear') }}</span>
                                    <input
                                        v-model.number="remoteYear"
                                        type="number"
                                        min="2007"
                                        max="2100"
                                        class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                                    />
                                </label>
                                <label class="block">
                                    <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.remoteMonth') }}</span>
                                    <select
                                        v-model.number="remoteMonth"
                                        class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                                    >
                                        <option v-for="month in monthOptions" :key="month.value" :value="month.value">
                                            {{ month.label }}
                                        </option>
                                    </select>
                                </label>
                            </template>
                        </div>

                        <div v-else class="mt-3">
                            <p v-if="remotePlatform === 'chesscom'" class="text-xs text-[var(--warn)]">
                                {{ t('newGame.remoteChessComUrlHint') }}
                            </p>
                            <label v-else class="block">
                                <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.remoteGameInput') }}</span>
                                <input
                                    v-model.trim="remoteGameInput"
                                    type="text"
                                    maxlength="300"
                                    autocomplete="off"
                                    spellcheck="false"
                                    :placeholder="t('newGame.remoteGamePlaceholder')"
                                    class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                                    @keydown.enter.prevent="loadRemoteGames"
                                />
                            </label>
                        </div>

                        <div class="mt-3 flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                :disabled="remoteLoading"
                                class="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                                @click="loadRemoteGames"
                            >
                                <Download class="h-4 w-4" aria-hidden="true" />
                                {{ remoteLoading ? t('newGame.remoteImporting') : t('newGame.remoteImport') }}
                            </button>
                        </div>
                        <p v-if="remoteError" class="mt-2 text-xs text-[var(--danger)]">{{ remoteError }}</p>

                        <div v-if="remoteGames.length" class="mt-3">
                            <p class="text-xs font-medium text-[var(--ink-muted)]">
                                {{ t('newGame.remoteChoose', { count: remoteGames.length }) }}
                            </p>
                            <div class="thin-scroll mt-2 grid max-h-60 gap-2 overflow-y-auto pr-1">
                                <button
                                    v-for="(game, index) in remoteGames"
                                    :key="index"
                                    type="button"
                                    class="rounded-xl border px-3 py-2 text-left text-xs transition"
                                    :class="
                                        selectedRemoteIndex === index
                                            ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                            : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                    "
                                    @click="selectRemoteGame(index)"
                                >
                                    <span class="block font-semibold text-[var(--ink)]">
                                        {{ metadataPlayers(game.metadata) }}
                                    </span>
                                    <span class="mt-0.5 block text-[var(--muted)]">
                                        {{ metadataSubtitle(game.metadata) }}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="mt-5 border-t border-[var(--line)] pt-5">
                        <h3 class="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                            {{ t('newGame.catalogTitle') }}
                        </h3>
                        <p class="mt-1 text-xs text-[var(--muted)]">{{ t('newGame.catalogHelp') }}</p>
                        <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
                            <label class="block min-w-0 flex-1">
                                <span class="sr-only">{{ t('newGame.catalogSearch') }}</span>
                                <input
                                    v-model="catalogQuery"
                                    type="text"
                                    maxlength="200"
                                    :placeholder="t('newGame.catalogSearchPlaceholder')"
                                    @keydown.enter.prevent="searchCatalog(false)"
                                    class="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                                />
                            </label>
                            <label class="block w-full sm:w-24">
                                <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.catalogYear') }}</span>
                                <input
                                    v-model.trim="catalogYear"
                                    type="text"
                                    inputmode="numeric"
                                    maxlength="4"
                                    :placeholder="t('newGame.catalogYearPlaceholder')"
                                    class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none"
                                />
                            </label>
                            <label class="block w-full sm:w-32">
                                <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('newGame.catalogResult') }}</span>
                                <select
                                    v-model="catalogResult"
                                    class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                                >
                                    <option value="">{{ t('newGame.catalogAllResults') }}</option>
                                    <option value="1-0">1-0</option>
                                    <option value="0-1">0-1</option>
                                    <option value="1/2-1/2">½-½</option>
                                </select>
                            </label>
                            <button
                                type="button"
                @click="searchCatalog(false)"
                                :disabled="catalogLoading"
                                class="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <Search class="h-4 w-4" aria-hidden="true" />
                                {{ catalogLoading ? t('newGame.catalogLoading') : t('newGame.catalogSearch') }}
                            </button>
                        </div>
                        <p v-if="catalogError" class="mt-2 text-xs text-[var(--danger)]">{{ catalogError }}</p>
                        <div v-if="catalogTotal > 0" class="mt-3 text-xs text-[var(--muted)]">
                            {{ t('newGame.catalogCount', { total: catalogTotal }) }}
                        </div>
                        <div
                            v-if="catalogItems.length"
                            class="thin-scroll mt-2 grid max-h-72 gap-2 overflow-y-auto pr-1"
                        >
                            <button
                                v-for="item in catalogItems"
                                :key="item.id"
                                type="button"
                                class="rounded-xl border px-3 py-2 text-left text-xs transition"
                                :class="
                                    catalogSelectedId === item.id
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="selectCatalogGame(item)"
                            >
                                <span class="block font-semibold text-[var(--ink)]">
                                    {{ metadataPlayers(item.metadata) }}
                                </span>
                                <span class="mt-0.5 block text-[var(--muted)]">
                                    {{ metadataSubtitle(item.metadata) }}
                                </span>
                            </button>
                        </div>
                        <p
                            v-else-if="!catalogLoading && !catalogError && catalogQuery.trim()"
                            class="mt-2 text-xs text-[var(--muted)]"
                        >
                            {{ t('newGame.catalogNoResults') }}
                        </p>
                        <button
                            v-if="catalogItems.length < catalogTotal"
                            type="button"
                            :disabled="catalogLoading"
                            class="mt-2 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:bg-[var(--surface-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                            @click="searchCatalog(true)"
                        >
                            {{ t('newGame.catalogLoadMore') }}
                        </button>
                    </div>
                </section>


                    <button
                        v-if="source === 'initial' || (source === 'import' && !result)"
                        type="button"
                        class="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink-strong)] sm:hidden"
                        :aria-expanded="showAdvanced"
                        @click="showAdvanced = !showAdvanced"
                    >
                        <ChevronDown
                            class="h-4 w-4 transition-transform"
                            :class="showAdvanced ? 'rotate-180' : ''"
                            aria-hidden="true"
                        />
                        {{ showAdvanced ? t('newGame.hideAdvanced') : t('newGame.advanced') }}
                    </button>

                    <div
                        v-if="
                            source !== 'pgn' &&
                            (source === 'fen' || showAdvanced || (source === 'import' && result))
                        "
                        class="mt-5"
                    >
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
                                :readonly="source !== 'fen'"
                                :aria-readonly="source !== 'fen'"
                                :placeholder="t('newGame.fenPlaceholder')"
                                class="mt-1.5 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 font-mono text-xs text-[var(--ink-soft)] placeholder:text-[var(--muted-2)] focus:border-sky-500/60 focus:outline-none readonly:cursor-default readonly:opacity-75"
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
                                class="min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition sm:py-2.5"
                                :class="
                                    mode === 'study'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="mode = 'study'"
                            >
                                <span class="block font-semibold">{{ t('newGame.modeStudy') }}</span>
                                <span class="mt-0.5 hidden text-xs text-[var(--muted)] sm:block">{{ t('newGame.modeStudyHelp') }}</span>
                            </button>
                            <button
                                type="button"
                                class="min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition sm:py-2.5"
                                :class="
                                    mode === 'engine'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="mode = 'engine'"
                            >
                                <span class="block font-semibold">{{ t('newGame.modeEngine') }}</span>
                                <span class="mt-0.5 hidden text-xs text-[var(--muted)] sm:block">{{ t('newGame.modeEngineHelp') }}</span>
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
                                class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition"
                                :class="
                                    orientation === 'white'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="orientation = 'white'"
                            >
                                <ChessKing class="h-4 w-4" aria-hidden="true" />
                                {{ t('common.white') }}
                            </button>
                            <button
                                type="button"
                                class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition"
                                :class="
                                    orientation === 'black'
                                        ? 'border-sky-500/60 bg-sky-500/10 text-[var(--ink-strong)]'
                                        : 'border-[var(--line)] bg-[var(--surface-soft-2)] text-[var(--ink-muted)] hover:bg-[var(--surface-soft)]'
                                "
                                @click="orientation = 'black'"
                            >
                                <ChessKing class="h-4 w-4" aria-hidden="true" />
                                {{ t('common.black') }}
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
                            :disabled="saving || (source === 'pgn' ? !pgnInput.trim() : !normalizedFen)"
                            class="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <LoaderCircle v-if="saving" class="h-4 w-4 animate-spin" aria-hidden="true" />
                            <Plus v-else class="h-4 w-4" aria-hidden="true" />
                            {{ saving ? t('newGame.creating') : t('newGame.create') }}
                        </button>
                        <RouterLink
                            to="/games"
                            class="inline-flex items-center gap-1 text-sm text-[var(--muted)] transition hover:text-[var(--ink-strong)]"
                        >
                            <X class="h-4 w-4" aria-hidden="true" />
                            {{ t('newGame.cancel') }}
                        </RouterLink>
                    </div>
                </form>
            </div>

            <aside
                class="lg:sticky lg:top-20 lg:self-start"
                :class="
                    source === 'pgn' || source === 'fen' || (source === 'import' && result)
                        ? 'block'
                        : 'hidden lg:block'
                "
            >
                <div class="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl">
                    <div class="mb-3 flex items-center justify-between text-xs text-[var(--muted)]">
                        <span>{{ source === 'pgn' ? t('newGame.pgnBoardPreview') : t('newGame.boardPanelTitle') }}</span>
                        <span v-if="source !== 'pgn'">{{ t('newGame.boardPanelSubtitle') }}</span>
                    </div>
                    <ChessBoard
                        v-if="source === 'pgn'"
                        :fen="parsedPgn?.finalFen || START_FEN"
                        :orientation="orientation"
                        movable="none"
                    />
                    <SetupBoard v-else :fen="boardFen" :orientation="orientation" @update:fen="onBoardUpdate" />
                    <p v-if="source !== 'pgn'" class="mt-3 text-xs text-[var(--muted-2)]">{{ t('newGame.boardHint') }}</p>
                </div>
            </aside>
        </div>
    </div>
</template>
