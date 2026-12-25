<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    Check,
    ChevronDown,
    MessageCircle,
    Pause,
    Play,
    RotateCcw,
    SkipForward,
    Star,
} from '@lucide/vue';
import { REVIEW_PLAYBACK_SPEEDS } from '../reviewPlayback';

const props = defineProps({
    bestActive: { type: Boolean, default: false },
    playing: { type: Boolean, default: false },
    keyPly: { type: Number, default: null },
    hasProgress: { type: Boolean, default: false },
    canRestart: { type: Boolean, default: false },
    showCoach: { type: Boolean, default: true },
    speed: { type: Number, default: REVIEW_PLAYBACK_SPEEDS.fast },
});

const emit = defineEmits(['coach', 'best', 'next', 'restart', 'change-speed']);
const { t } = useI18n();
const rootEl = ref(null);
const speedMenuOpen = ref(false);

const nextLabel = computed(() => {
    if (props.playing) return t('gameAnalysis.pause');
    if (props.keyPly !== null || props.hasProgress) return t('gameAnalysis.continue');
    return t('game.reviewStart');
});

const speedOptions = computed(() => [
    { value: REVIEW_PLAYBACK_SPEEDS.normal, label: t('gameAnalysis.speedNormal') },
    { value: REVIEW_PLAYBACK_SPEEDS.fast, label: t('gameAnalysis.speedFast') },
]);

const currentSpeedLabel = computed(
    () =>
        speedOptions.value.find((option) => option.value === props.speed)?.label ||
        speedOptions.value[0].label,
);

function selectSpeed(value) {
    speedMenuOpen.value = false;
    emit('change-speed', value);
}

function restartPlayback() {
    speedMenuOpen.value = false;
    emit('restart');
}

function onDocumentClick(event) {
    if (!speedMenuOpen.value) return;
    if (rootEl.value && !rootEl.value.contains(event.target)) {
        speedMenuOpen.value = false;
    }
}

onMounted(() => document.addEventListener('click', onDocumentClick));
onBeforeUnmount(() => document.removeEventListener('click', onDocumentClick));
</script>

<template>
    <div
        ref="rootEl"
        class="flex items-center gap-1"
        @keydown.esc.stop="speedMenuOpen = false"
    >
        <button
            v-if="showCoach"
            type="button"
            class="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-[11px] font-semibold text-[var(--muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
            @click="emit('coach')"
        >
            <MessageCircle class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.coachTitle') }}</span>
        </button>
        <button
            type="button"
            class="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-[11px] font-semibold transition"
            :class="
                bestActive
                    ? 'bg-[var(--surface-2)] text-[var(--accent)] ring-1 ring-inset ring-[var(--line)]'
                    : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
            "
            :aria-pressed="bestActive"
            @click="emit('best')"
        >
            <Star class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ t('game.reviewBest') }}</span>
        </button>
        <div
            class="relative flex min-w-0 flex-[1.5] items-stretch rounded-full bg-sky-500 font-bold text-white shadow-lg shadow-sky-500/20"
        >
            <button
                type="button"
                class="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-l-full px-2.5 py-2 text-[11px] transition hover:bg-sky-400"
                @click="emit('next')"
            >
                <Pause v-if="playing" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <SkipForward v-else-if="keyPly !== null" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <Play v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span class="truncate">{{ nextLabel }}</span>
            </button>
            <button
                type="button"
                class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-r-full border-l border-white/25 px-2.5 transition hover:bg-sky-400"
                :aria-label="`${t('gameAnalysis.speed')}: ${currentSpeedLabel}`"
                :title="`${t('gameAnalysis.speed')}: ${currentSpeedLabel}`"
                aria-haspopup="menu"
                :aria-expanded="speedMenuOpen"
                @click.stop="speedMenuOpen = !speedMenuOpen"
            >
                <ChevronDown
                    class="h-3.5 w-3.5 transition-transform"
                    :class="speedMenuOpen ? 'rotate-180' : ''"
                    aria-hidden="true"
                />
            </button>
            <div
                v-if="speedMenuOpen"
                class="absolute bottom-full right-0 z-50 mb-2 w-36 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1 shadow-2xl"
                role="menu"
                :aria-label="t('gameAnalysis.speed')"
            >
                <div
                    class="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-2)]"
                >
                    {{ t('gameAnalysis.speed') }}
                </div>
                <button
                    v-for="option in speedOptions"
                    :key="option.value"
                    type="button"
                    role="menuitemradio"
                    :aria-checked="option.value === speed"
                    class="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition"
                    :class="
                        option.value === speed
                            ? 'bg-sky-500/15 text-[var(--accent)]'
                            : 'text-[var(--ink-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                    "
                    @click="selectSpeed(option.value)"
                >
                    <span>{{ option.label }}</span>
                    <Check v-if="option.value === speed" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
                <template v-if="canRestart">
                    <div class="my-1 border-t border-[var(--line)]"></div>
                    <button
                        type="button"
                        role="menuitem"
                        class="flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--ink-muted)] transition hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]"
                        @click="restartPlayback"
                    >
                        <RotateCcw class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {{ t('gameAnalysis.restart') }}
                    </button>
                </template>
            </div>
        </div>
    </div>
</template>
