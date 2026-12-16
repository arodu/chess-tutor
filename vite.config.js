import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

function getCommitInfo() {
    const envDate = process.env.APP_COMMIT_DATE?.trim();
    const envSha = process.env.APP_COMMIT_SHA?.trim();
    if (envDate) {
        return { sha: envSha || '', date: envDate };
    }
    try {
        const output = execFileSync('git', ['log', '-1', '--format=%h%x09%cI'], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
        const [sha, date] = output.split('\t');
        if (sha && date) return { sha, date };
    } catch {
        // Build contexts without git metadata fall back to the build timestamp.
    }
    return { sha: '', date: new Date().toISOString() };
}

const commitInfo = getCommitInfo();

export default defineConfig({
    base: process.env.VITE_BASE_PATH || '/',
    define: {
        __APP_COMMIT_SHA__: JSON.stringify(commitInfo.sha),
        __APP_COMMIT_DATE__: JSON.stringify(commitInfo.date),
    },
    plugins: [
        vue(),
        tailwindcss(),
        VitePWA({
            registerType: 'autoUpdate',
            useCredentials: true,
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
