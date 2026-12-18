<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Pause, Play, RotateCcw, SkipForward, Square } from '@lucide/vue';
import {
    CLASSIFICATION_MARKS,
    CLASSIFICATION_STYLES,
    formatEval,
    localizedSan,
} from '../chessUtils';

const props = defineProps({
    analysis: { type: Object, default: null },
    currentPly: { type: Number, default: 0 },
    keyPly: { type: Number, default: null },
    playing: { type: Boolean, default: false },
    speed: { type: Number, default: 1500 },
});

const emit = defineEmits(['play', 'pause', 'continue', 'stop', 'change-speed']);
const { t, locale } = useI18n();

const totalMoves = computed(() => props.analysis?.moves?.length || 0);
const progressPly = computed(() => Math.min(Math.max(props.currentPly, 0), totalMoves.value));
const keyMove = computed(() => {
    if (props.keyPly === null || props.keyPly === undefined) return null;
    return props.analysis?.moves?.[props.keyPly - 1] || null;
});

const keySide = computed(() => {
    if (!keyMove.value) return '';
    return keyMove.value.color === 'w' ? t('common.whiteLower') : t('common.blackLower');
});

const keyComment = computed(() => {
    const move = keyMove.value;
    if (!move) return '';
    const keyByClassification = {
        blunder: 'gameAnalysis.commentBlunder',
        mistake: 'gameAnalysis.commentMistake',
        inaccuracy: 'gameAnalysis.commentInaccuracy',
    };
    const key = keyByClassification[move.classification] || 'gameAnalysis.commentMistake';
    const lost = Number(move.loss_pawns || 0);
    let text = t(key, {
        side: keySide.value,
        loss: lost.toFixed(2).replace(/\.?0+$/, ''),
    });
    if (move.best_move?.san) {
        text += ` ${t('gameAnalysis.betterWas', {
            move: localizedSan(move.best_move.san, locale.value),
        })}`;
    }
    return text;
});

function classStyle(classification) {
    return CLASSIFICATION_STYLES[classification] || CLASSIFICATION_STYLES.good;
}

function classMark(classification) {
    return CLASSIFICATION_MARKS[classification] || '';
}

function formatMomentEval(value) {
    return value ? formatEval(value, 'w') : '—';
}

function formatSan(san) {
    return localizedSan(san, locale.value);
}
</script>

<template>
    <div class="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
                <button
                    v-if="keyPly !== null"
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-[var(--ok)] transition hover:bg-emerald-500/25"
                    @click="emit('continue')"
                >
                    <SkipForward class="h-3.5 w-3.5" aria-hidden="true" />
                    {{ t('gameAnalysis.continue') }}
                </button>
                <button
                    v-else-if="playing"
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('pause')"
                >
                    <Pause class="h-3.5 w-3.5" aria-hidden="true" />
                    {{ t('gameAnalysis.pause') }}
                </button>
                <button
                    v-else
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink)] transition hover:bg-[var(--surface-hover)]"
                    @click="emit('play')"
                >
                    <RotateCcw v-if="progressPly >= totalMoves && totalMoves > 0" class="h-3.5 w-3.5" aria-hidden="true" />
                    <Play v-else class="h-3.5 w-3.5" aria-hidden="true" />
                    {{
                        progressPly >= totalMoves && totalMoves > 0
                            ? t('gameAnalysis.restart')
                            : t('gameAnalysis.play')
                    }}
                </button>
                <button
                    v-if="playing || keyPly !== null"
                    type="button"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
                    @click="emit('stop')"
                >
                    <Square class="h-3 w-3" aria-hidden="true" />
                    {{ t('gameAnalysis.stop') }}
                </button>
            </div>

            <div class="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)]">
                <span class="tabular-nums">
                    {{ t('gameAnalysis.playbackProgress', { current: progressPly, total: totalMoves }) }}
                </span>
                <label class="flex items-center gap-1.5">
                    <span>{{ t('gameAnalysis.speed') }}</span>
                    <select
                        :value="speed"
                        class="rounded-md border border-[var(--line)] bg-[var(--surface-inset)] px-1.5 py-1 text-[11px] text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                        @change="emit('change-speed', Number($event.target.value))"
                    >
                        <option :value="2200">{{ t('gameAnalysis.speedSlow') }}</option>
                        <option :value="1500">{{ t('gameAnalysis.speedNormal') }}</option>
                        <option :value="800">{{ t('gameAnalysis.speedFast') }}</option>
                    </select>
                </label>
            </div>
        </div>

        <div
            v-if="keyMove"
            class="mt-3 rounded-lg border px-3 py-2.5 text-xs leading-relaxed"
            :class="classStyle(keyMove.classification)"
        >
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                    <span class="font-mono text-[11px] text-[var(--muted-2)]">
                        {{ keyMove.color === 'b' ? `${keyMove.move_number}...` : `${keyMove.move_number}.` }}
                    </span>
                    <span class="font-mono text-sm font-bold">{{ formatSan(keyMove.san) }}</span>
                    <span class="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset">
                        {{ classMark(keyMove.classification) }}
                        {{ t(`classifications.${keyMove.classification}`) }}
                    </span>
                </div>
                <span class="font-mono text-[11px] tabular-nums">
                    {{ formatMomentEval(keyMove.eval_before_white) }}
                    →
                    {{ formatMomentEval(keyMove.eval_after_white) }}
                </span>
            </div>
            <p class="mt-1.5 font-medium">{{ keyComment }}</p>
        </div>
    </div>
</template>
