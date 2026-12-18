<script setup>
import { computed } from 'vue';
import { settings } from '../settings.js';

const props = defineProps({
    player: { type: Object, required: true },
});

const base = import.meta.env.BASE_URL || '/';
const pieceSrc = computed(
    () =>
        `${base}pieces/${settings.pieceSet}/${props.player.color === 'black' ? 'bN' : 'wN'}.svg`,
);

const badgeClasses = {
    turn: 'bg-emerald-500/10 text-[var(--ok)] ring-emerald-500/25',
    thinking: 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25',
    check: 'bg-red-500/10 text-[var(--danger)] ring-red-500/25',
    checkmate: 'bg-emerald-500/15 text-[var(--ok)] ring-emerald-500/30',
    draw: 'bg-[var(--surface-soft)] text-[var(--muted)] ring-[var(--line)]',
};
</script>

<template>
    <div
        class="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 shadow-sm sm:px-3"
    >
        <div class="flex min-w-0 items-center gap-2.5">
            <span
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border sm:h-9 sm:w-9"
                :class="
                    player.color === 'black'
                        ? 'border-violet-500/30 bg-violet-500/10'
                        : 'border-sky-500/30 bg-sky-500/10'
                "
                aria-hidden="true"
            >
                <img :src="pieceSrc" alt="" draggable="false" class="h-6 w-6 select-none sm:h-7 sm:w-7" />
            </span>
            <div class="min-w-0">
                <div class="truncate text-sm font-semibold leading-tight text-[var(--ink-strong)]">
                    {{ player.name }}
                </div>
                <div
                    v-if="player.subtitle"
                    class="truncate text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]"
                >
                    {{ player.subtitle }}
                </div>
            </div>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
            <span
                v-if="player.badge"
                class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset"
                :class="badgeClasses[player.badge.tone] || badgeClasses.draw"
            >
                <span
                    v-if="player.badge.tone === 'turn'"
                    class="h-1.5 w-1.5 animate-pulse rounded-full bg-current"
                    aria-hidden="true"
                ></span>
                <span
                    v-else-if="player.badge.tone === 'thinking'"
                    class="h-2.5 w-2.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                    aria-hidden="true"
                ></span>
                {{ player.badge.text }}
            </span>
            <span
                class="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset"
                :class="
                    player.color === 'black'
                        ? 'bg-violet-500/10 text-[var(--violet)] ring-violet-500/25'
                        : 'bg-sky-500/10 text-[var(--accent)] ring-sky-500/25'
                "
            >
                {{ player.colorLabel }}
            </span>
        </div>
    </div>
</template>
