<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { winProbWhite } from '../chessUtils';

const props = defineProps({
    evalWhite: { type: Object, default: null },
    turn: { type: String, default: 'w' },
    orientation: { type: String, default: 'white' },
});

const { t } = useI18n();
const hasEval = computed(() => props.evalWhite !== null && props.evalWhite !== undefined);
const whiteProb = computed(() => Math.round(winProbWhite(props.evalWhite, props.turn) * 100));
const whiteOnBottom = computed(() => props.orientation === 'white');
const title = computed(() =>
    hasEval.value ? t('game.evalBarTitle', { value: whiteProb.value }) : t('game.noAnalysis'),
);
</script>

<template>
    <div
        class="flex w-2 shrink-0 flex-col self-stretch overflow-hidden rounded-full bg-slate-900 ring-1 ring-[var(--line-strong)] sm:w-2.5"
        :title="title"
        :aria-label="title"
    >
        <template v-if="hasEval && whiteOnBottom">
            <div class="bg-[var(--surface-2)] transition-all duration-500" :style="{ height: `${100 - whiteProb}%` }"></div>
            <div class="bg-[#f8fafc] transition-all duration-500" :style="{ height: `${whiteProb}%` }"></div>
        </template>
        <template v-else-if="hasEval">
            <div class="bg-[#f8fafc] transition-all duration-500" :style="{ height: `${whiteProb}%` }"></div>
            <div class="bg-[var(--surface-2)] transition-all duration-500" :style="{ height: `${100 - whiteProb}%` }"></div>
        </template>
        <div v-else class="h-full w-full bg-[var(--surface-2)]/70"></div>
    </div>
</template>
