import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ChessDb } from '../server/db.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function catalogRecord(overrides = {}) {
    return {
        hash: 'hash-1',
        title: 'Alpha vs Beta',
        white: 'Alpha',
        black: 'Beta',
        white_elo: 1800,
        black_elo: 1700,
        event: 'Test Event',
        site: 'Test Site',
        round: '1',
        date: '2020-01-02',
        year: 2020,
        result: '1-0',
        eco: 'C20',
        opening: 'King Pawn',
        time_control: '600+0',
        variant: 'Standard',
        tags: ['sacrifice', 'short'],
        pgn: '[Event "Test Event"]\n\n1. e4 e5 1-0',
        move_count: 2,
        source: 'test',
        source_url: 'https://example.test/game/1',
        search_text: 'alpha beta test event 2020 1-0',
        ...overrides,
    };
}

test('ChessDb migrates older game tables by adding variations and metadata', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-db-migration-'));
    const file = path.join(dir, 'old.sqlite');
    const old = new DatabaseSync(file);
    old.exec(`
        CREATE TABLE games (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title VARCHAR NOT NULL,
            source VARCHAR NOT NULL DEFAULT 'manual',
            mode VARCHAR NOT NULL DEFAULT 'study',
            initial_fen VARCHAR NOT NULL,
            fen VARCHAR NOT NULL,
            moves TEXT,
            pgn TEXT,
            orientation VARCHAR NOT NULL DEFAULT 'white',
            engine_level INTEGER NOT NULL DEFAULT 5,
            created_at DATETIME,
            updated_at DATETIME
        );
    `);
    old.close();

    const repo = new ChessDb(file);
    t.after(() => {
        repo.close();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    const columns = repo.db.prepare('PRAGMA table_info(games)').all().map((column) => column.name);
    assert.ok(columns.includes('variations'));
    assert.ok(columns.includes('metadata'));

    const game = repo.createGame({ title: 'Migrated', initial_fen: START_FEN, fen: START_FEN });
    assert.equal(game.title, 'Migrated');
    assert.deepEqual(game.variations, []);
    assert.deepEqual(game.metadata, {});
});

test('ChessDb stores, replaces and deletes cached game analyses', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-db-analysis-'));
    const repo = new ChessDb(path.join(dir, 'analysis.sqlite'));
    t.after(() => {
        repo.close();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    const game = repo.createGame({ title: 'Review', initial_fen: START_FEN, fen: START_FEN });
    assert.equal(repo.getGameAnalysis(game.id), null);

    const saved = repo.saveGameAnalysis(game.id, 'fingerprint-1', {
        accuracy: { white: 90, black: 80 },
        summary: 'Nice game',
    });
    assert.equal(saved.game_id, game.id);
    assert.equal(saved.fingerprint, 'fingerprint-1');
    assert.equal(saved.analysis.summary, 'Nice game');
    assert.equal(saved.analysis.accuracy.white, 90);
    assert.equal(typeof saved.updated_at, 'string');

    const replaced = repo.saveGameAnalysis(game.id, 'fingerprint-2', {
        accuracy: { white: 95, black: 70 },
    });
    assert.equal(replaced.fingerprint, 'fingerprint-2');
    assert.equal(replaced.analysis.summary, undefined);
    assert.equal(replaced.analysis.accuracy.white, 95);

    repo.db
        .prepare('UPDATE game_analyses SET analysis = ? WHERE game_id = ?')
        .run('not-json', game.id);
    assert.equal(repo.getGameAnalysis(game.id), null);

    repo.saveGameAnalysis(game.id, 'fingerprint-3', { accuracy: { white: 50, black: 50 } });
    repo.deleteGame(game.id);
    assert.equal(repo.getGameAnalysis(game.id), null);
});

test('ChessDb coexists with users/sessions tables from another app and migrates FKs', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-db-conflict-'));
    const file = path.join(dir, 'shared.sqlite');
    const other = new DatabaseSync(file);
    other.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name VARCHAR NOT NULL,
            email VARCHAR NOT NULL UNIQUE,
            password VARCHAR NOT NULL
        );
        INSERT INTO users (name, email, password) VALUES ('Other App', 'other@example.com', 'hash');
        CREATE TABLE sessions (
            id VARCHAR PRIMARY KEY,
            user_id INTEGER,
            ip_address VARCHAR,
            payload TEXT,
            last_activity INTEGER
        );
        INSERT INTO sessions (id, user_id, payload, last_activity)
        VALUES ('other-session', 1, '{}', 1);
    `);
    other.close();

    const repo = new ChessDb(file);
    t.after(() => {
        repo.close();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    const user = repo.createUser({
        email: 'owner@example.com',
        displayName: 'Owner',
        passwordHash: 'hash',
        role: 'owner',
    });
    assert.equal(user.id, 1);
    const legacy = repo.createGame({ title: 'Legacy', initial_fen: START_FEN, fen: START_FEN });
    assert.equal(repo.claimLegacyGames(user.id), 1);
    assert.equal(repo.getGame(legacy.id, user.id).title, 'Legacy');

    const tokenHash = 'token-hash';
    repo.createSession(user.id, tokenHash, new Date(Date.now() + 60_000));
    assert.equal(repo.getSessionUser(tokenHash).email, 'owner@example.com');

    assert.equal(
        repo.db.prepare('SELECT COUNT(*) AS count FROM users').get().count,
        1,
    );
    assert.equal(
        repo.db.prepare('SELECT id FROM sessions').get().id,
        'other-session',
    );
    assert.equal(
        repo.db.prepare('PRAGMA foreign_key_list(auth_sessions)').all()
            .find((fk) => fk.from === 'user_id').table,
        'auth_users',
    );
    assert.equal(
        repo.db.prepare('PRAGMA foreign_key_list(games)').all()
            .find((fk) => fk.from === 'user_id').table,
        'auth_users',
    );
});

test('ChessDb creates, reads, updates, lists and deletes games', () => {
    const repo = new ChessDb(':memory:');
    const game = repo.createGame({
        title: 'Original',
        source: 'manual',
        mode: 'study',
        initial_fen: START_FEN,
        fen: START_FEN,
        moves: [{ san: 'e4' }],
        variations: [{ id: 'var-1' }],
        metadata: { white: 'Alice' },
        pgn: '[Event "Original"]',
        orientation: 'white',
        engine_level: 5,
    });

    assert.equal(typeof game.id, 'number');
    assert.equal(game.title, 'Original');
    assert.deepEqual(game.moves, [{ san: 'e4' }]);
    assert.deepEqual(game.variations, [{ id: 'var-1' }]);
    assert.deepEqual(game.metadata, { white: 'Alice' });
    assert.equal(game.engine_level, 5);

    const listed = repo.listGames();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, game.id);
    assert.equal(listed[0].move_count, 1);
    assert.equal(listed[0].metadata.white, 'Alice');

    const updated = repo.updateGame(game.id, {
        title: 'Renamed',
        moves: [],
        variations: [{ id: 'var-2' }],
        metadata: { black: 'Bob' },
        pgn: null,
        orientation: 'black',
        engine_level: '12',
        source: 'ignored-field',
    });
    assert.equal(updated.title, 'Renamed');
    assert.deepEqual(updated.moves, []);
    assert.deepEqual(updated.variations, [{ id: 'var-2' }]);
    assert.deepEqual(updated.metadata, { black: 'Bob' });
    assert.equal(updated.pgn, null);
    assert.equal(updated.orientation, 'black');
    assert.equal(updated.engine_level, 12);
    assert.equal(updated.source, 'manual');

    assert.equal(repo.deleteGame(999999), false);
    assert.equal(repo.deleteGame(game.id), true);
    assert.equal(repo.getGame(game.id), null);
    repo.close();
});

test('ChessDb tolerates corrupt JSON columns and null mappings', () => {
    const repo = new ChessDb(':memory:');
    const info = repo.db
        .prepare(
            `INSERT INTO games (title, source, mode, initial_fen, fen, moves, pgn, orientation, engine_level, variations, metadata, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
            'Broken',
            'manual',
            'study',
            START_FEN,
            START_FEN,
            'not-json',
            null,
            'white',
            5,
            'not-json',
            'not-json',
            '2026-01-01 00:00:00',
            '2026-01-01 00:00:00',
        );
    const broken = repo.getGame(Number(info.lastInsertRowid));
    assert.deepEqual(broken.moves, []);
    assert.deepEqual(broken.variations, []);
    assert.deepEqual(broken.metadata, {});

    const arrayMetadata = repo.updateGame(broken.id, { metadata: ['not', 'an', 'object'] });
    assert.deepEqual(arrayMetadata.metadata, {});
    assert.equal(repo.mapGame(null), null);
    assert.equal(repo.mapMessage(null), null);
    assert.equal(repo.mapCatalogItem(null), null);
    repo.close();
});

test('ChessDb stores messages and cascades deletion with the game', () => {
    const repo = new ChessDb(':memory:');
    const game = repo.createGame({ title: 'Chat', initial_fen: START_FEN, fen: START_FEN });
    const first = repo.addMessage(game.id, 'user', 'Hola', START_FEN);
    const second = repo.addMessage(game.id, 'assistant', 'Respuesta');
    assert.equal(first.role, 'user');
    assert.equal(first.fen, START_FEN);
    assert.equal(second.fen, null);

    const messages = repo.listMessages(game.id);
    assert.equal(messages.length, 2);
    assert.deepEqual(messages.map((message) => message.content), ['Hola', 'Respuesta']);

    repo.deleteMessage(first.id);
    assert.equal(repo.listMessages(game.id).length, 1);
    repo.deleteGame(game.id);
    assert.deepEqual(repo.listMessages(game.id), []);
    repo.close();
});

test('ChessDb upserts, updates and reads catalog games with filters and escapes', () => {
    const repo = new ChessDb(':memory:');

    const first = repo.upsertCatalogGame(catalogRecord());
    assert.equal(first.created, true);
    const second = repo.upsertCatalogGame(catalogRecord({ title: 'Updated Alpha' }));
    assert.equal(second.created, false);
    assert.equal(second.id, first.id);
    assert.equal(repo.countCatalog(), 1);

    const detail = repo.getCatalogGame(first.id);
    assert.equal(detail.title, 'Updated Alpha');
    assert.equal(detail.metadata.white, 'Alpha');
    assert.equal(detail.metadata.whiteElo, 1800);
    assert.equal(detail.metadata.platform, 'catalog');
    assert.equal(detail.metadata.sourceName, 'test');
    assert.equal(detail.metadata.url, 'https://example.test/game/1');
    assert.deepEqual(detail.tags, ['sacrifice', 'short']);
    assert.match(detail.pgn, /1\. e4/);

    repo.upsertCatalogGame(
        catalogRecord({
            hash: 'hash-2',
            title: 'Beta Gamma',
            year: 2021,
            result: '0-1',
            source: 'import',
            search_text: 'beta gamma 100xtest',
        }),
    );
    repo.upsertCatalogGame(
        catalogRecord({
            hash: 'hash-3',
            title: 'Literal Percent',
            year: 2020,
            search_text: 'literal 100%_test pattern',
        }),
    );
    assert.equal(repo.countCatalog(), 3);

    const byName = repo.searchCatalog({ q: 'ALPHA' });
    assert.equal(byName.total, 1);
    assert.equal(byName.items[0].title, 'Updated Alpha');

    const byLiteral = repo.searchCatalog({ q: '100%_test' });
    assert.equal(byLiteral.total, 1);
    assert.equal(byLiteral.items[0].title, 'Literal Percent');

    const byYear = repo.searchCatalog({ year: 2020 });
    assert.equal(byYear.total, 2);
    assert.deepEqual(
        byYear.items.map((item) => item.metadata.year).sort(),
        [2020, 2020],
    );

    const byResult = repo.searchCatalog({ result: '0-1' });
    assert.equal(byResult.total, 1);
    assert.equal(byResult.items[0].title, 'Beta Gamma');

    const bySource = repo.searchCatalog({ source: 'test' });
    assert.equal(bySource.total, 2);
    assert.ok(bySource.items.every((item) => item.metadata.sourceName === 'test'));

    const paged = repo.searchCatalog({ limit: 1, offset: 1 });
    assert.equal(paged.total, 3);
    assert.equal(paged.items.length, 1);
    assert.equal(paged.items[0].title, 'Updated Alpha');

    repo.db.prepare('UPDATE catalog_games SET tags = ? WHERE id = ?').run('not-json', first.id);
    assert.deepEqual(repo.getCatalogGame(first.id).tags, []);
    repo.close();
});
