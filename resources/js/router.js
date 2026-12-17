import { createRouter, createWebHistory } from 'vue-router';
import GamesView from './views/GamesView.vue';
import NewGameView from './views/NewGameView.vue';
import GameView from './views/GameView.vue';

const routes = [
    { path: '/', redirect: (to) => ({ path: '/games', query: to.query, hash: to.hash }) },
    { path: '/games', name: 'games', component: GamesView },
    { path: '/games/new', name: 'new-game', component: NewGameView },
    { path: '/games/:id', name: 'game', component: GameView, props: true },
    { path: '/puzzles/daily', name: 'daily-puzzle', component: GameView, props: { puzzle: 'daily' } },
    // Legacy Spanish paths kept as redirects for old bookmarks.
    { path: '/partidas', redirect: '/games' },
    { path: '/partidas/nueva', redirect: { name: 'new-game' } },
    { path: '/importar', redirect: { name: 'new-game', query: { source: 'import' } } },
    { path: '/:pathMatch(.*)*', redirect: '/games' },
];

export default createRouter({
    history: createWebHistory(import.meta.env.BASE_URL || '/'),
    routes,
});
