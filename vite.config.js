import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [
        vue(),
        tailwindcss(),
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png'],
            manifest: {
                name: 'Chess Tutor',
                short_name: 'Chess Tutor',
                description:
                    'Self-hosted chess tutor with Stockfish analysis, AI explanations, hints, move feedback, variations, PGN import and a daily puzzle.',
                lang: 'en',
                start_url: './',
                scope: './',
                display: 'standalone',
                orientation: 'any',
                background_color: '#0b1220',
                theme_color: '#0b1220',
                icons: [
                    {
                        src: 'pwa-192x192.png',
                        sizes: '192x192',
                        type: 'image/png',
                    },
                    {
                        src: 'pwa-512x512.png',
                        sizes: '512x512',
                        type: 'image/png',
                    },
                    {
                        src: 'pwa-maskable-512x512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable',
                    },
                ],
                shortcuts: [
                    {
                        name: 'Games',
                        short_name: 'Games',
                        url: './games',
                        icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
                    },
                    {
                        name: 'New game',
                        short_name: 'New game',
                        url: './games/new',
                        icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
                    },
                    {
                        name: 'Daily puzzle',
                        short_name: 'Puzzle',
                        url: './puzzles/daily',
                        icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
                    },
                ],
            },
            workbox: {
                globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
                navigateFallback: 'index.html',
                navigateFallbackDenylist: [/\/api\//, /\/up$/],
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                skipWaiting: true,
            },
            devOptions: {
                enabled: false,
            },
        }),
    ],
    build: {
        outDir: 'dist',
        emptyOutDir: true,
    },
    server: {
        proxy: {
            '/api': 'http://127.0.0.1:3000',
        },
    },
});
