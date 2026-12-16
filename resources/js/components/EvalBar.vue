<script setup>
import { computed } from 'vue';
import { winProbWhite } from '../chessUtils';

const props = defineProps({
    evalWhite: { type: Object, default: null },
    turn: { type: String, default: 'w' },
    orientation: { type: String, default: 'white' },
});

const whiteProb = computed(() => Math.round(winProbWhite(props.evalWhite, props.turn) * 100));
const whiteOnBottom = computed(() => props.orientation === 'white');
</script>

<template>
    <div
        class="flex w-2 shrink-0 flex-col self-stretch overflow-hidden rounded-full bg-slate-900 ring-1 ring-[var(--line-strong)] sm:w-2.5"
        :title="`Probabilidad de victoria blanca: ${whiteProb}%`"
    >
        <template v-if="whiteOnBottom">
            <div class="bg-[var(--surface-2)] transition-all duration-500" :style="{ height: `${100 - whiteProb}%` }"></div>
            <div class="bg-[#f8fafc] transition-all duration-500" :style="{ height: `${whiteProb}%` }"></div>
        </template>
        <template v-else>
            <div class="bg-[#f8fafc] transition-all duration-500" :style="{ height: `${whiteProb}%` }"></div>
            <div class="bg-[var(--surface-2)] transition-all duration-500" :style="{ height: `${100 - whiteProb}%` }"></div>
        </template>
    </div>
</template>
