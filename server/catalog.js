import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { metadataFromHeaders, parsePgn } from './metadata.js';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SEED_FILE = path.join(MODULE_DIR, 'seed', 'catalog.pgn');
const SEED_SOURCE_URL = 'https://www.pgnmentor.com/files.html';

export function normalizeSearchText(value) {
    return String(value ?? '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function buildSearchText(record) {
    return normalizeSearchText(
        [
            record.title,
            record.white,
            record.black,
            record.white_elo,
            record.black_elo,
            record.event,
            record.site,
            record.round,
            record.date,
            record.year,
            record.result,
            record.eco,
            record.opening,
            record.time_control,
            record.variant,
            ...(record.tags || []),
        ]
            .filter((value) => value !== null && value !== undefined && value !== '')
            .join(' '),
    );
}

export function splitPgnGames(text) {
    const raw = String(text ?? '')
        .replace(/^\uFEFF/, '')
        .replace(/\r\n?/g, '\n');
    const lines = raw.split('\n');
    const games = [];
    let current = [];
    let currentHasMoves = false;

    const flush = () => {
        const joined = current.join('\n').trim();
        if (joined && currentHasMoves) games.push(joined);
        current = [];
        currentHasMoves = false;
    };

    const headerPattern = /^\[\s*[A-Za-z0-9_]+\s+".*"\s*\]\s*$/;
    const eventPattern = /^\[\s*Event\s+"/i;

    for (const line of lines) {
        const trimmed = line.trim();
        const isHeader = headerPattern.test(trimmed);
        if (eventPattern.test(trimmed) && currentHasMoves) flush();
        else if (isHeader && currentHasMoves) flush();

        current.push(line);
        if (!isHeader && trimmed && !trimmed.startsWith(';') && !trimmed.startsWith('%')) {
            currentHasMoves = true;
        }
    }
    flush();
    return games;
}

export function catalogRecordFromPgn(pgn, { source = 'pgn', sourceUrl = null } = {}) {
    const text = String(pgn ?? '').trim();
    if (!text) throw new Error('Empty PGN.');

    const parsed = parsePgn(text);
    if (!parsed.history.length) throw new Error('PGN has no moves.');

    const meta = metadataFromHeaders(parsed.headers);
    const rawDate = String(parsed.headers.UTCDate || parsed.headers.Date || '').trim();
    const rawYearMatch = /^(\d{4})/.exec(rawDate);
    const year = meta.date
        ? Number(meta.date.slice(0, 4))
        : rawYearMatch
          ? Number(rawYearMatch[1])
          : null;
    const tagsRaw = parsed.headers.Tags ?? parsed.headers.Tags2 ?? '';
    const tags = String(tagsRaw)
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);

    const white = meta.white || null;
    const black = meta.black || null;
    const title =
        white && black
            ? `${white} vs ${black}`
            : meta.event || meta.opening || 'Classic game';

    const hashSource = JSON.stringify({
        white,
        black,
        date: meta.date,
        event: meta.event,
        moves: parsed.history.map((move) => move.san),
    });
    const hash = crypto.createHash('sha256').update(hashSource).digest('hex');

    const record = {
        hash,
        title: title.slice(0, 200),
        white,
        black,
        white_elo: meta.whiteElo ?? null,
        black_elo: meta.blackElo ?? null,
        event: meta.event ?? null,
        site: meta.site ?? null,
        round: meta.round ?? null,
        date: meta.date ?? null,
        year: Number.isFinite(year) ? year : null,
        result: meta.result ?? null,
        eco: meta.eco ?? null,
        opening: meta.opening ?? null,
        time_control: meta.timeControl ?? null,
        variant: meta.variant ?? null,
        tags,
        pgn: text,
        move_count: parsed.history.length,
        source,
        source_url: sourceUrl ?? meta.url ?? null,
    };
    record.search_text = buildSearchText(record);
    return record;
}

export function importPgnText(db, text, { source = 'pgn', sourceUrl = null } = {}) {
    const pgnGames = splitPgnGames(text);
    const summary = {
        total: pgnGames.length,
        created: 0,
        updated: 0,
        skipped: 0,
        errors: [],
    };

    for (const pgn of pgnGames) {
        try {
            const record = catalogRecordFromPgn(pgn, { source, sourceUrl });
            const result = db.upsertCatalogGame(record);
            if (result.created) summary.created += 1;
            else summary.updated += 1;
        } catch (error) {
            summary.skipped += 1;
            if (summary.errors.length < 10) summary.errors.push(error.message);
        }
    }
    return summary;
}

export function seedCatalogIfEmpty(db) {
    if (db.countCatalog() > 0) return { skipped: true, reason: 'not-empty' };
    if (!fs.existsSync(SEED_FILE)) return { skipped: true, reason: 'missing-seed' };
    try {
        const text = fs.readFileSync(SEED_FILE, 'utf8');
        return {
            skipped: false,
            ...importPgnText(db, text, { source: 'seed', sourceUrl: SEED_SOURCE_URL }),
        };
    } catch (error) {
        console.warn(`[chess-tutor] could not seed catalog: ${error.message}`);
        return { skipped: true, reason: 'error', error: error.message };
    }
}

export function seedCatalogFile() {
    return SEED_FILE;
}
