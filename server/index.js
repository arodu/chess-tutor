import { loadConfig, loadEnvFileIfPresent } from './config.js';
import { createApp } from './app.js';

loadEnvFileIfPresent();

const config = loadConfig();
const { app, db } = createApp({ config });

const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[chess-tutor] listening on :${config.port}`);
});

function shutdown(signal) {
    console.log(`[chess-tutor] ${signal} received, shutting down`);
    server.close(() => {
        db.close();
        process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
