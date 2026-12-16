import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../resources/js/locales/en/messages.js';
import es from '../resources/js/locales/es/messages.js';

function flattenMessages(messages, prefix = '', out = {}) {
    for (const [key, value] of Object.entries(messages)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            flattenMessages(value, path, out);
        } else {
            out[path] = value;
        }
    }
    return out;
}

function placeholders(value) {
    return [...String(value).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
}

test('English and Spanish locale files expose the same non-empty keys and placeholders', () => {
    const english = flattenMessages(en);
    const spanish = flattenMessages(es);

    assert.deepEqual(Object.keys(spanish).sort(), Object.keys(english).sort());
    for (const [key, value] of Object.entries(english)) {
        assert.equal(typeof value, 'string', `en ${key} should be a string`);
        assert.ok(value.trim().length > 0, `en ${key} should not be empty`);
        assert.equal(typeof spanish[key], 'string', `es ${key} should be a string`);
        assert.ok(spanish[key].trim().length > 0, `es ${key} should not be empty`);
        assert.deepEqual(
            placeholders(spanish[key]),
            placeholders(value),
            `placeholders mismatch for ${key}`,
        );
    }
});
