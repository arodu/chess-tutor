import test from 'node:test';
import assert from 'node:assert/strict';
import { ServiceError } from '../server/errors.js';
import { ScreenshotImporter } from '../server/screenshot.js';

const VALID_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

function makeImporter({ available = true, response = '', error = null, maxTokens = 1234 } = {}) {
    const calls = [];
    const llm = {
        visionAvailable: () => available,
        vision: async (...args) => {
            calls.push(args);
            if (error) throw error;
            return response;
        },
    };
    const importer = new ScreenshotImporter(llm, { llm: { visionMaxTokens: maxTokens } });
    return { importer, calls };
}

test('ScreenshotImporter delegates availability and fails when vision is unavailable', async () => {
    const { importer } = makeImporter({ available: false });
    assert.equal(importer.available(), false);
    await assert.rejects(
        () => importer.recognize('data:image/png;base64,abc'),
        (error) => {
            assert.ok(error instanceof ServiceError);
            assert.equal(error.status, 503);
            return true;
        },
    );
});

test('ScreenshotImporter builds prompts with orientation hints and token settings', async () => {
    const { importer, calls } = makeImporter({
        response: JSON.stringify({ fen: VALID_FEN, confidence: 0.9 }),
        maxTokens: 999,
    });
    const result = await importer.recognize(
        'data:image/png;base64,abc',
        'white',
        'b',
        'es',
    );
    assert.equal(result.valid, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'data:image/png;base64,abc');
    assert.match(calls[0][1], /blancas|white/i);
    assert.equal(calls[0][2], 999);
    assert.equal(calls[0][3], 'es');

    const { importer: fallbackTokens, calls: fallbackCalls } = makeImporter({
        response: JSON.stringify({ fen: VALID_FEN }),
        maxTokens: null,
    });
    await fallbackTokens.recognize('data:image/png;base64,abc', 'black', 'w');
    assert.equal(fallbackCalls[0][2], 4000);
});

test('ScreenshotImporter parses fenced JSON, clamps confidence and applies side overrides', async () => {
    const { importer } = makeImporter({
        response:
            '```json\n{"fen":"8/8/8/8/4k3/8/8/4K3 w","confidence":1.8,"notes":"  posición  ","bottom_color":"black"}\n```',
    });
    const result = await importer.recognize('data:image/png;base64,abc', null, 'b');
    assert.equal(result.valid, true);
    assert.equal(result.fen, '8/8/8/8/4k3/8/8/4K3 b - - 0 1');
    assert.equal(result.raw_fen, '8/8/8/8/4k3/8/8/4K3 w');
    assert.equal(result.confidence, 1);
    assert.equal(result.notes, 'posición');
    assert.equal(result.bottom_color, 'black');
    assert.equal(result.error, null);

    const { importer: stringConfidence } = makeImporter({
        response: 'prefix {"fen":"' + VALID_FEN + '","confidence":"0.42","notes":""} suffix',
    });
    const parsed = await stringConfidence.recognize('data:image/png;base64,abc');
    assert.equal(parsed.valid, true);
    assert.equal(parsed.confidence, 0.42);
    assert.equal(parsed.notes, '');

    const { importer: clampedLow } = makeImporter({
        response: JSON.stringify({ fen: VALID_FEN, confidence: '-2' }),
    });
    assert.equal((await clampedLow.recognize('data:image/png;base64,abc')).confidence, 0);
});

test('ScreenshotImporter extracts FENs from plain text and reports invalid/missing positions', async () => {
    const { importer } = makeImporter({
        response: `Here is the board:\n${VALID_FEN}\nready`,
        maxTokens: 500,
    });
    const fromText = await importer.recognize('data:image/png;base64,abc');
    assert.equal(fromText.valid, true);
    assert.equal(fromText.fen, VALID_FEN);
    assert.equal(fromText.raw_fen, VALID_FEN);
    assert.equal(fromText.confidence, null);
    assert.equal(fromText.bottom_color, null);

    const { importer: invalidFen } = makeImporter({
        response: JSON.stringify({ fen: 'not a valid fen', confidence: 0.2, notes: 'dudosa' }),
    });
    const invalid = await invalidFen.recognize('data:image/png;base64,abc');
    assert.equal(invalid.valid, false);
    assert.equal(invalid.fen, null);
    assert.equal(invalid.raw_fen, 'not a valid fen');
    assert.equal(typeof invalid.error, 'string');

    const { importer: missing } = makeImporter({ response: 'no board here' });
    const empty = await missing.recognize('data:image/png;base64,abc');
    assert.equal(empty.valid, false);
    assert.equal(empty.raw_fen, null);
    assert.equal(typeof empty.error, 'string');
});

test('ScreenshotImporter JSON and FEN extraction helpers handle edge cases', () => {
    const { importer } = makeImporter();

    assert.deepEqual(importer.extractJson('{"a":1}'), { a: 1 });
    assert.deepEqual(importer.extractJson('```json\n{"a":2}\n```'), { a: 2 });
    assert.deepEqual(importer.extractJson('text before {"a":{"b":3}} after'), { a: { b: 3 } });
    assert.equal(importer.extractJson('[1,2,3]'), null);
    assert.equal(importer.extractJson('null'), null);
    assert.equal(importer.extractJson('invalid {broken'), null);
    assert.equal(importer.extractJson(null), null);

    assert.equal(
        importer.extractFenFromText(`position: ${VALID_FEN} end`),
        VALID_FEN,
    );
    assert.equal(importer.extractFenFromText('nothing'), null);
    assert.equal(importer.extractFenFromText(null), null);
});
