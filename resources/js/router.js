import { createRouter, createWebHistory } from 'vue-router';
import GamesView from './views/GamesView.vue';
import NewGameView from './views/NewGameView.vue';
import ImportView from './views/ImportView.vue';
import GameView from './views/GameView.vue';

const routes = [
    { path: '/', redirect: '/partidas' },
    { path: '/partidas', name: 'games', component: GamesView },
    { path: '/partidas/nueva', name: 'new-game', component: NewGameView },
    { path: '/importar', name: 'import', component: ImportView },
    { path: '/partidas/:id', name: 'game', component: GameView, props: true },
    { path: '/:pathMatch(.*)*', redirect: '/partidas' },
];

export default createRouter({
    history: createWebHistory(import.meta.env.BASE_URL || '/'),
    routes,
});
