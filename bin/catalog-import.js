#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { loadConfig, loadEnvFileIfPresent } from '../server/config.js';
import { ChessDb } from '../server/db.js';
import { importPgnText } from '../server/catalog.js';

function usage() {
    console.log(`Usage: node bin/catalog-import.js [options] <file-or-directory>...

Imports PGN games into the local historical catalog (SQLite).
Supports .pgn files, directories of .pgn files, .gz files and .zip archives (via unzip).

Options:
  --source <name>      Source label stored with imported games (default: file name)
  --source-url <url>   Source URL stored with imported games
  --db <path>          SQLite database path (default: DB_DATABASE / ./data/database.sqlite)
  -h, --help           Show this help`);
}

function parseArgs(argv) {
    const options = { source: null, sourceUrl: null, db: null, files: [] };
    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '-h' || arg === '--help') {
            usage();
            process.exit(0);
        }
        if (arg === '--source') {
            options.source = argv[++i] || null;
        } else if (arg === '--source-url') {
            options.sourceUrl = argv[++i] || null;
        } else if (arg === '--db') {
            options.db = argv[++i] || null;
        } else if (arg.startsWith('--')) {
            console.error(`Unknown option: ${arg}`);
            usage();
            process.exit(1);
        } else {
            options.files.push(arg);
        }
    }
    return options;
}

function collectFiles(entry) {
    const stat = fs.statSync(entry);
    if (stat.isFile()) return [entry];
    if (!stat.isDirectory()) return [];
    const out = [];
    for (const dirent of fs.readdirSync(entry, { withFileTypes: true })) {
        const full = path.join(entry, dirent.name);
        if (dirent.isDirectory()) out.push(...collectFiles(full));
        else if (dirent.isFile()) out.push(full);
    }
    return out;
}

function readPgnFile(filePath) {
    const lower = filePath.toLowerCase();
    if (lower.endsWith('.pgn')) return fs.readFileSync(filePath, 'utf8');
    if (lower.endsWith('.gz')) return zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8');
    if (lower.endsWith('.zip')) {
        try {
            return execFileSync('unzip', ['-p', filePath, '*.pgn'], {
                encoding: 'utf8',
                maxBuffer: 512 * 1024 * 1024,
            });
        } catch (error) {
            throw new Error(`Could not read zip archive with unzip: ${error.message}`);
        }
    }
    return null;
}

function defaultSourceName(filePath) {
    return path
        .basename(filePath)
        .replace(/\.(pgn|zip|gz)$/i, '')
        .replace(/[^A-Za-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50) || 'pgn';
}

function main() {
    const options = parseArgs(process.argv.slice(2));
    if (!options.files.length) {
        usage();
        process.exit(1);
    }

    loadEnvFileIfPresent();
    const config = loadConfig();
    const dbPath = options.db || config.dbPath;
    const db = new ChessDb(dbPath);
    const totals = { files: 0, total: 0, created: 0, updated: 0, skipped: 0, errors: [] };

    try {
        const files = [];
        for (const entry of options.files) {
            if (!fs.existsSync(entry)) {
                console.error(`Not found: ${entry}`);
                continue;
            }
            for (const file of collectFiles(entry)) {
                if (/\.(pgn|zip|gz)$/i.test(file)) files.push(file);
            }
        }

        if (!files.length) {
            console.error('No .pgn, .zip or .gz files found.');
            process.exitCode = 1;
            return;
        }

        for (const file of files) {
            let text;
            try {
                text = readPgnFile(file);
            } catch (error) {
                console.error(`Skipping ${file}: ${error.message}`);
                totals.errors.push(`${file}: ${error.message}`);
                continue;
            }
            if (!text) continue;

            const source = options.source || defaultSourceName(file);
            const summary = importPgnText(db, text, {
                source,
                sourceUrl: options.sourceUrl,
            });
            totals.files += 1;
            totals.total += summary.total;
            totals.created += summary.created;
            totals.updated += summary.updated;
            totals.skipped += summary.skipped;
            totals.errors.push(...summary.errors);
            console.log(
                `${file}: ${summary.created} new, ${summary.updated} updated, ${summary.skipped} skipped (${summary.total} total)`,
            );
        }

        console.log(
            `\nCatalog at ${dbPath}: ${totals.created} new, ${totals.updated} updated, ${totals.skipped} skipped from ${totals.files} files (${totals.total} games).`,
        );
        if (totals.errors.length) {
            console.warn(`Warnings (${totals.errors.length}):`);
            for (const message of totals.errors.slice(0, 10)) console.warn(`- ${message}`);
        }
    } finally {
        db.close();
    }
}

main();
