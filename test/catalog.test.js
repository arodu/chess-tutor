import test from 'node:test';
import assert from 'node:assert/strict';
import { ChessDb } from '../server/db.js';
import {
    catalogRecordFromPgn,
    importPgnText,
    normalizeSearchText,
    seedCatalogIfEmpty,
    splitPgnGames,
} from '../server/catalog.js';

const GAME_A = `[Event "Event A"]
[Site "https://example.test/game-a"]
[Date "2020.01.02"]
[Round "1"]
[White "Alpha"]
[Black "Beta"]
[Result "1-0"]
[WhiteElo "1800"]
[Tags "sacrifice, short"]

1. e4 e5 1-0`;

const GAME_B = `[Event "Event B"]
[Date "2021.??.??"]
[White "Gamma"]
[Black "Delta"]
[Result "0-1"]

1. d4 d5 0-1`;

const NO_MOVES = `[Event "No moves"]

*`;

test('normalizeSearchText strips diacritics, lowercases and collapses whitespace', () => {
    assert.equal(normalizeSearchText('  José   Pérez  '), 'jose perez');
    assert.equal(normalizeSearchText('Añejo\t\tÑandú'), 'anejo nandu');
    assert.equal(normalizeSearchText(null), '');
    assert.equal(normalizeSearchText(undefined), '');
});

test('splitPgnGames handles BOM, CRLF, comments and discards header-only blocks', () => {
    const text =
        '\uFEFF' +
        GAME_A.replace(/\n/g, '\r\n') +
        '\r\n\r\n; comment between games\r\n\r\n' +
        NO_MOVES.replace(/\n/g, '\r\n') +
        '\r\n\r\n' +
        GAME_B.replace(/\n/g, '\r\n') +
        '\r\n\r\n[Event "Header only"]\r\n[White "Nobody"]\r\n';

    const games = splitPgnGames(text);
    assert.equal(games.length, 3);
    assert.ok(!games[0].startsWith('\uFEFF'));
    assert.match(games[0], /Event "Event A"/);
    assert.match(games[1], /Event "No moves"/);
    assert.match(games[2], /Event "Event B"/);
    assert.ok(games.every((game) => !game.includes('Header only')));
    assert.deepEqual(splitPgnGames(''), []);
});

test('catalogRecordFromPgn extracts metadata, tags, year, source and deterministic hashes', () => {
    assert.throws(() => catalogRecordFromPgn(''), /Empty PGN/);
    assert.throws(() => catalogRecordFromPgn(NO_MOVES), /no moves/i);

    const record = catalogRecordFromPgn(GAME_A, {
        source: 'test-source',
        sourceUrl: 'https://example.test/imported',
    });
    assert.equal(record.title, 'Alpha vs Beta');
    assert.equal(record.white, 'Alpha');
    assert.equal(record.black, 'Beta');
    assert.equal(record.white_elo, 1800);
    assert.equal(record.black_elo, null);
    assert.equal(record.event, 'Event A');
    assert.equal(record.site, 'https://example.test/game-a');
    assert.equal(record.date, '2020-01-02');
    assert.equal(record.year, 2020);
    assert.equal(record.result, '1-0');
    assert.equal(record.eco, null);
    assert.deepEqual(record.tags, ['sacrifice', 'short']);
    assert.equal(record.move_count, 2);
    assert.equal(record.source, 'test-source');
    assert.equal(record.source_url, 'https://example.test/imported');
    assert.equal(record.hash.length, 64);
    assert.match(record.search_text, /alpha beta/);

    const repeated = catalogRecordFromPgn(GAME_A);
    assert.equal(repeated.hash, record.hash);
    assert.equal(repeated.source_url, 'https://example.test/game-a');

    const changed = catalogRecordFromPgn(GAME_A.replace('1. e4 e5', '1. e4 e6'));
    assert.notEqual(changed.hash, record.hash);

    const yearFallback = catalogRecordFromPgn(GAME_B);
    assert.equal(yearFallback.date, null);
    assert.equal(yearFallback.year, 2021);
    assert.equal(yearFallback.title, 'Gamma vs Delta');

    const noPlayers = catalogRecordFromPgn('[Event "Only Event"]\n\n1. c4 *');
    assert.equal(noPlayers.title, 'Only Event');
    const noMetadata = catalogRecordFromPgn('1. c4 *');
    assert.equal(noMetadata.title, 'Classic game');
});

test('importPgnText reports created, updated and skipped games and caps errors', (t) => {
    const db = new ChessDb(':memory:');
    t.after(() => db.close());

    const text = `${GAME_A}\n\n${NO_MOVES}\n\n${GAME_B}`;
    const first = importPgnText(db, text, { source: 'test' });
    assert.equal(first.total, 3);
    assert.equal(first.created, 2);
    assert.equal(first.updated, 0);
    assert.equal(first.skipped, 1);
    assert.deepEqual(first.errors, ['PGN has no moves.']);
    assert.equal(db.countCatalog(), 2);

    const second = importPgnText(db, text, { source: 'test' });
    assert.equal(second.created, 0);
    assert.equal(second.updated, 2);
    assert.equal(second.skipped, 1);
    assert.equal(db.countCatalog(), 2);

    const manyBad = Array.from({ length: 12 }, (_, index) => `[Event "Bad ${index}"]\n\n*`).join(
        '\n\n',
    );
    const badSummary = importPgnText(db, manyBad);
    assert.equal(badSummary.total, 12);
    assert.equal(badSummary.skipped, 12);
    assert.equal(badSummary.errors.length, 10);
});

test('seedCatalogIfEmpty skips when the catalog already contains games', (t) => {
    const db = new ChessDb(':memory:');
    t.after(() => db.close());
    const summary = importPgnText(db, '[Event "Existing"]\n\n1. e4 *', { source: 'test' });
    assert.equal(summary.created, 1);
    assert.deepEqual(seedCatalogIfEmpty(db), { skipped: true, reason: 'not-empty' });
});
