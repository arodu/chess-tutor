<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
    CLASSIFICATION_ARROW_COLORS,
    CLASSIFICATION_MARKS,
    localizedSan,
} from '../chessUtils';

const props = defineProps({
    moves: { type: Array, default: () => [] },
    reviewAnalysis: { type: Object, default: null },
    startNumber: { type: Number, default: 1 },
    viewIndex: { type: Number, default: 0 },
    disabled: { type: Boolean, default: false },
});

const emit = defineEmits(['select']);
const { t, locale } = useI18n();
const listEl = ref(null);

const tokens = computed(() => {
    let number = props.startNumber;
    return props.moves.map((move, index) => {
        let numberLabel = '';
        if (move.color === 'w') {
            numberLabel = `${number}.`;
        } else if (index === 0) {
            numberLabel = `${number}...`;
        }
        const token = { move, index, numberLabel };
        if (move.color === 'b') number += 1;
        return token;
    });
});

function formatSan(san) {
    return localizedSan(san, locale.value);
}

function classificationFor(move, index) {
    return (
        move?.evaluation?.classification ||
        props.reviewAnalysis?.moves?.[index]?.classification ||
        null
    );
}

function classMark(classification) {
    return CLASSIFICATION_MARKS[classification] || '';
}

function classColor(classification) {
    return CLASSIFICATION_ARROW_COLORS[classification] || '#94a3b8';
}

function scrollActiveIntoView() {
    nextTick(() => {
        const container = listEl.value;
        if (!container) return;
        const active = container.querySelector('[data-active-move="true"]');
        if (!active) return;
        const containerRect = container.getBoundingClientRect();
        const activeRect = active.getBoundingClientRect();
        const left =
            container.scrollLeft +
            (activeRect.left - containerRect.left) -
            (containerRect.width - activeRect.width) / 2;
        container.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    });
}

watch([() => props.viewIndex, () => props.moves], scrollActiveIntoView);
onMounted(scrollActiveIntoView);
</script>

<template>
    <div
        ref="listEl"
        class="thin-scroll flex min-w-0 items-center gap-1 overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 font-mono text-[11px] text-[var(--ink-muted)]"
    >
        <template v-for="token in tokens" :key="`${token.index}-${token.move.uid || token.move.san}`">
            <span v-if="token.numberLabel" class="shrink-0 text-[10px] text-[var(--muted-2)]">
                {{ token.numberLabel }}
            </span>
            <button
                type="button"
                :disabled="disabled"
                :data-active-move="viewIndex - 1 === token.index ? 'true' : undefined"
                class="shrink-0 rounded-md px-1 py-0.5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50"
                :class="
                    viewIndex - 1 === token.index
                        ? 'bg-sky-500/20 text-[var(--accent)] ring-1 ring-inset ring-sky-500/30'
                        : 'text-[var(--ink-soft)] hover:bg-[var(--surface-hover)]'
                "
                :title="token.move.description || formatSan(token.move.san)"
                @click="emit('select', token.index + 1)"
            >
                {{ formatSan(token.move.san) }}
                <span
                    v-if="classificationFor(token.move, token.index)"
                    class="ml-0.5 text-[10px] font-bold"
                    :style="{ color: classColor(classificationFor(token.move, token.index)) }"
                    :title="t(`classifications.${classificationFor(token.move, token.index)}`)"
                    aria-hidden="true"
                >
                    {{ classMark(classificationFor(token.move, token.index)) }}
                </span>
            </button>
        </template>
    </div>
</template>
