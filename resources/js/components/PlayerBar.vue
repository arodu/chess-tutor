<script setup>
import { computed } from 'vue';
import { settings } from '../settings.js';

const props = defineProps({
    player: { type: Object, required: true },
    compact: { type: Boolean, default: false },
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
        class="flex min-w-0 items-center justify-between border border-[var(--line)] bg-[var(--surface)] shadow-sm"
        :class="
            compact
                ? 'gap-1.5 rounded-md px-2 py-0.5'
                : 'gap-2 rounded-lg px-2 py-1.5 lg:gap-3 lg:rounded-xl lg:px-3 lg:py-2'
        "
    >
        <div class="flex min-w-0 items-center" :class="compact ? 'gap-1.5' : 'gap-2 lg:gap-2.5'">
            <span v-if="compact" class="h-1.5 w-1.5 shrink-0 rounded-full" :class="player.color === 'black' ? 'bg-violet-400' : 'bg-sky-400'" aria-hidden="true"></span>
            <span
                v-else
                class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border lg:h-9 lg:w-9 lg:rounded-lg"
                :class="
                    player.color === 'black'
                        ? 'border-violet-500/30 bg-violet-500/10'
                        : 'border-sky-500/30 bg-sky-500/10'
                "
                aria-hidden="true"
            >
                <img :src="pieceSrc" alt="" draggable="false" class="h-4 w-4 select-none lg:h-7 lg:w-7" />
            </span>
            <div class="min-w-0">
                <div class="flex min-w-0 items-baseline gap-1.5">
                    <div
                        class="truncate font-semibold leading-tight text-[var(--ink-strong)]"
                        :class="compact ? 'text-[11px]' : 'text-xs lg:text-sm'"
                    >
                        {{ player.name }}
                    </div>
                    <div
                        v-if="player.subtitle && !compact"
                        class="truncate text-[9px] font-semibold uppercase tracking-wide text-[var(--muted)] lg:hidden"
                    >
                        {{ player.subtitle }}
                    </div>
                </div>
                <div
                    v-if="player.subtitle && !compact"
                    class="hidden truncate text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)] lg:block"
                >
                    {{ player.subtitle }}
                </div>
            </div>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
            <span
                v-if="player.badge"
                class="inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold uppercase tracking-wide ring-1 ring-inset"
                :class="[
                    badgeClasses[player.badge.tone] || badgeClasses.draw,
                    compact ? 'px-1.5 py-0 text-[9px]' : 'px-2 py-0.5 text-[10px]',
                ]"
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
        </div>
    </div>
</template>
