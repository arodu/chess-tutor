<script setup>
import { RouterLink, RouterView, useRoute } from 'vue-router';

const route = useRoute();
</script>

<template>
    <div class="min-h-screen">
        <header class="sticky top-0 z-40 border-b border-white/5 bg-slate-950/80 backdrop-blur">
            <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
                <RouterLink to="/partidas" class="flex items-center gap-3">
                    <span
                        class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-2xl leading-none text-white shadow-lg shadow-sky-500/20"
                    >
                        ♞
                    </span>
                    <span class="flex flex-col">
                        <span class="text-base font-bold tracking-tight text-white">Tutor de Ajedrez</span>
                        <span class="text-xs text-slate-400">Aprendé con IA y Stockfish</span>
                    </span>
                </RouterLink>

                <nav class="flex items-center gap-1 text-sm">
                    <RouterLink
                        to="/partidas"
                        class="rounded-lg px-3 py-1.5 font-medium transition"
                        :class="
                            route.path === '/partidas'
                                ? 'bg-white/10 text-white'
                                : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        "
                    >
                        Partidas
                    </RouterLink>
                    <RouterLink
                        to="/partidas/nueva"
                        class="rounded-lg px-3 py-1.5 font-medium transition"
                        :class="
                            route.path === '/partidas/nueva'
                                ? 'bg-white/10 text-white'
                                : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        "
                    >
                        Nueva partida
                    </RouterLink>
                    <RouterLink
                        to="/importar"
                        class="rounded-lg px-3 py-1.5 font-medium transition"
                        :class="
                            route.path === '/importar'
                                ? 'bg-white/10 text-white'
                                : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        "
                    >
                        Importar captura
                    </RouterLink>
                </nav>
            </div>
        </header>

        <main class="mx-auto max-w-6xl px-4 py-6">
            <RouterView />
        </main>
    </div>
</template>
