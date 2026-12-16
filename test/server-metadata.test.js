import test from 'node:test';
import assert from 'node:assert/strict';
import {
    cleanInt,
    cleanNumber,
    cleanResult,
    cleanText,
    dateFromEpochMs,
    dateFromEpochSeconds,
    mergeMetadata,
    metadataFromHeaders,
    moveEntryFromHistory,
    normalizeDate,
    parsePgn,
} from '../server/metadata.js';

test('server metadata cleaners normalize values and placeholders', () => {
    assert.equal(cleanText('  Alice '), 'Alice');
    for (const value of [null, undefined, '', '?', '??', '???', '????', '-', '????.??.??']) {
        assert.equal(cleanText(value), null);
    }
    assert.equal(cleanInt('1800'), 1800);
    assert.equal(cleanInt('12.6'), 13);
    assert.equal(cleanInt('bad'), null);
    assert.equal(cleanNumber('0.5'), 0.5);
    assert.equal(cleanNumber('bad'), null);
    assert.equal(cleanResult('1-0'), '1-0');
    assert.equal(cleanResult('*'), null);
    assert.equal(cleanResult('?'), null);
});

test('server metadata dates normalize dotted, ISO and epoch values', () => {
    assert.equal(normalizeDate('2026-12-16T10:00:00Z'), '2026-12-16');
    assert.equal(normalizeDate('2026.12.16'), '2026-12-16');
    assert.equal(normalizeDate('2026.13.01'), null);
    assert.equal(normalizeDate('invalid'), null);

    assert.equal(dateFromEpochMs(Date.UTC(2026, 11, 16, 12)), '2026-12-16');
    assert.equal(dateFromEpochMs(0), null);
    assert.equal(dateFromEpochMs('bad'), null);
    assert.equal(dateFromEpochSeconds(Date.UTC(2026, 11, 16, 12) / 1000), '2026-12-16');
    assert.equal(dateFromEpochSeconds(-1), null);
    assert.equal(dateFromEpochSeconds(undefined), null);
});

test('server mergeMetadata and metadataFromHeaders keep valid fields only', () => {
    assert.deepEqual(
        mergeMetadata(null, ['skip'], { white: 'Alice', black: '', rating: null }, { black: 'Bob' }),
        { white: 'Alice', black: 'Bob' },
    );
    const meta = metadataFromHeaders({
        White: 'Alice',
        Black: '?',
        WhiteElo: '1800',
        BlackElo: 'x',
        Result: '*',
        Date: '2026.12.16',
        Event: 'Rated',
        Site: 'https://example.test/game',
        TimeControl: '300+2',
        Variant: 'Standard',
        ECO: 'C20',
        Opening: 'Opening',
        Termination: 'Normal',
        GameId: 'game123',
    });
    assert.deepEqual(meta, {
        white: 'Alice',
        whiteElo: 1800,
        date: '2026-12-16',
        event: 'Rated',
        site: 'https://example.test/game',
        url: 'https://example.test/game',
        timeControl: '300+2',
        variant: 'Standard',
        eco: 'C20',
        opening: 'Opening',
        termination: 'Normal',
        gameId: 'game123',
    });
    assert.deepEqual(metadataFromHeaders(), {});
});

test('parsePgn and moveEntryFromHistory produce serializable move data', () => {
    const parsed = parsePgn('[Event "Test"]\n\n1. e4 e5 2. Nf3 *');
    assert.equal(parsed.headers.Event, 'Test');
    assert.equal(parsed.history.length, 3);
    assert.equal(parsed.history[2].san, 'Nf3');
    assert.equal(typeof parsed.finalFen, 'string');

    const entry = moveEntryFromHistory(parsed.history[0], 0, 'game-1');
    assert.deepEqual(entry, {
        uid: 'game-1-0',
        san: 'e4',
        uci: 'e2e4',
        from: 'e2',
        to: 'e4',
        promotion: null,
        description: null,
        color: 'w',
        fen_after: parsed.history[0].after,
    });
});
