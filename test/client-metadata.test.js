import test from 'node:test';
import assert from 'node:assert/strict';
import {
    cleanMetadataInt,
    cleanMetadataText,
    formatMetadataDate,
    mergeMetadata,
    metadataFromPgnHeaders,
    normalizeMetadataDate,
    pgnTitleFromMetadata,
} from '../resources/js/metadata.js';

test('metadata text and integer cleaners reject placeholders and trim values', () => {
    for (const value of [null, undefined, '', '   ', '?', '??', '???', '????', '-', '????.??.??', '????.??.??']) {
        assert.equal(cleanMetadataText(value), null, `expected placeholder ${JSON.stringify(value)} to be null`);
    }
    assert.equal(cleanMetadataText('  Alice  '), 'Alice');
    assert.equal(cleanMetadataInt('1800'), 1800);
    assert.equal(cleanMetadataInt('12.6'), 13);
    assert.equal(cleanMetadataInt('invalid'), null);
    assert.equal(cleanMetadataInt(''), null);
    assert.equal(cleanMetadataInt(null), null);
});

test('metadata date normalization accepts ISO and dotted dates and rejects invalid values', () => {
    assert.equal(normalizeMetadataDate('2026-12-16T10:20:30Z'), '2026-12-16');
    assert.equal(normalizeMetadataDate('2026.12.16'), '2026-12-16');
    assert.equal(normalizeMetadataDate('2026.13.16'), null);
    assert.equal(normalizeMetadataDate('2026.12.32'), null);
    assert.equal(normalizeMetadataDate('not a date'), null);
    assert.equal(normalizeMetadataDate(null), null);
});

test('mergeMetadata skips invalid parts and blank fields while allowing overrides', () => {
    assert.deepEqual(
        mergeMetadata(
            null,
            ['array'],
            { white: 'Alice', black: 'Bob', event: '', rating: null, ignored: undefined },
            { black: 'Carol', date: '2026-12-16' },
        ),
        { white: 'Alice', black: 'Carol', date: '2026-12-16' },
    );
    assert.deepEqual(mergeMetadata(), {});
});

test('metadataFromPgnHeaders maps headers, URLs, game IDs and ignores placeholders', () => {
    const meta = metadataFromPgnHeaders({
        White: 'Alice',
        Black: 'Bob',
        WhiteElo: '1800',
        BlackElo: 'bad',
        Result: '1-0',
        UTCDate: '2026.12.16',
        Event: 'Rated',
        Site: 'https://lichess.org/abcd1234',
        Round: '-',
        TimeControl: '600+0',
        Variant: 'Standard',
        ECO: 'C20',
        Opening: "King's Pawn",
        Termination: 'Normal',
        GameId: 'abcd1234',
    });
    assert.deepEqual(meta, {
        white: 'Alice',
        black: 'Bob',
        whiteElo: 1800,
        result: '1-0',
        date: '2026-12-16',
        event: 'Rated',
        site: 'https://lichess.org/abcd1234',
        timeControl: '600+0',
        variant: 'Standard',
        eco: 'C20',
        opening: "King's Pawn",
        termination: 'Normal',
        url: 'https://lichess.org/abcd1234',
        gameId: 'abcd1234',
    });

    const minimal = metadataFromPgnHeaders({ White: '?', Black: '-', Result: '*', Site: 'Chess.com' });
    assert.deepEqual(minimal, { site: 'Chess.com' });
    assert.deepEqual(metadataFromPgnHeaders(), {});
});

test('pgnTitleFromMetadata builds titles with player names or event fallback', () => {
    assert.equal(
        pgnTitleFromMetadata({ white: 'Alice', black: 'Bob', event: 'Rated blitz' }),
        'Rated blitz: Alice vs Bob',
    );
    assert.equal(pgnTitleFromMetadata({ white: 'Alice', black: 'Bob' }), 'Alice vs Bob');
    assert.equal(pgnTitleFromMetadata({ event: 'Event only' }), 'Event only');
    assert.equal(pgnTitleFromMetadata({}, 'Fallback'), 'Fallback');
    assert.equal(
        pgnTitleFromMetadata({ white: 'A'.repeat(120), black: 'B'.repeat(120) }).length,
        120,
    );
});

test('formatMetadataDate formats valid dates and falls back to year', () => {
    const formatted = formatMetadataDate({ date: '2026-12-16' }, 'en');
    assert.equal(typeof formatted, 'string');
    assert.match(formatted, /2026/);
    const dotted = formatMetadataDate({ date: '2026.12.16' }, 'es');
    assert.equal(typeof dotted, 'string');
    assert.match(dotted, /2026/);
    assert.equal(formatMetadataDate({ year: 1999 }, 'en'), '1999');
    assert.equal(formatMetadataDate({ date: 'bad' }, 'en'), null);
    assert.equal(formatMetadataDate({}, 'en'), null);
});
