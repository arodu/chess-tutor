<script setup>
import { ExternalLink } from '@lucide/vue';
import { useI18n } from 'vue-i18n';

defineProps({
    puzzle: { type: Object, required: true },
    state: { type: Object, required: true },
});

const { t } = useI18n();
</script>

<template>
    <div
        class="rounded-xl border px-4 py-3 text-xs"
        :class="
            state.status === 'solved'
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : state.wrong
                  ? 'border-red-500/30 bg-red-500/10'
                  : 'border-amber-500/30 bg-amber-500/10'
        "
    >
        <div class="hidden flex-wrap items-center justify-between gap-2 lg:flex">
            <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold text-[var(--ink-strong)]">{{ t('game.puzzleDailyTitle') }}</span>
                <span
                    v-if="puzzle.rating"
                    class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[var(--ink-muted)] ring-1 ring-inset ring-[var(--line)]"
                >
                    {{ t('game.puzzleRating', { rating: puzzle.rating }) }}
                </span>
                <span
                    v-for="theme in puzzle.themes || []"
                    :key="theme"
                    class="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] text-[var(--muted)]"
                >
                    {{ theme }}
                </span>
            </div>
            <a
                v-if="puzzle.url"
                :href="puzzle.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
            >
                {{ t('game.puzzleViewOnLichess') }}
                <ExternalLink class="h-3 w-3" aria-hidden="true" />
            </a>
        </div>
        <p v-if="state.status === 'solved'" class="mt-2 font-semibold text-[var(--ok)]">
            {{ t('game.puzzleSolvedTitle') }}
            {{
                t('game.puzzleSolvedBody', {
                    count: Math.ceil((puzzle.line?.length || 0) / 2),
                })
            }}
        </p>
        <p v-else-if="state.wrong" class="mt-2 font-semibold text-[var(--danger)]">
            {{ t('game.puzzleWrong') }}
        </p>
        <p v-else-if="!state.busy" class="mt-2 text-[var(--muted)]">
            {{
                puzzle.player_color === 'black'
                    ? t('game.puzzlePlayBlack')
                    : t('game.puzzlePlayWhite')
            }}
        </p>
        <p v-else class="mt-2 text-[var(--muted)]">{{ t('game.puzzleOpponentReply') }}</p>
    </div>
</template>
