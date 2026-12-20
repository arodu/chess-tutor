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

test('Spanish locale uses neutral Latin American Spanish instead of voseo', () => {
    const spanish = flattenMessages(es);
    const voseo =
        /\b(sos|vos|tenés|podés|querés|sabés|hacé|andá|vení|decí|mirá|probá|intentá|reproducí|elegí|escribí|tocá|presioná|seleccioná|arrastrá|esperá|activá|desactivá|guardá|cambiá|creá|cerrá|volvé|jugá|empezá|comenzá|seguí|pedí|dejá|sacá|agregá|quitá|buscá|usá|revisá|poné|ponés)\b/iu;
    const found = Object.entries(spanish).filter(([, value]) => voseo.test(value));
    assert.deepEqual(found, []);
});
