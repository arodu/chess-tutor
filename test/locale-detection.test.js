import test from 'node:test';
import assert from 'node:assert/strict';
import { detectBrowserLanguage, matchLocale } from '../resources/js/localeDetection.js';

const available = ['en', 'es'];

test('matchLocale matches exact codes, regional variants and underscores', () => {
    assert.equal(matchLocale('es', available), 'es');
    assert.equal(matchLocale('es-AR', available), 'es');
    assert.equal(matchLocale('ES_es', available), 'es');
    assert.equal(matchLocale('en-US', available), 'en');
    assert.equal(matchLocale('fr-FR', available), null);
    assert.equal(matchLocale('', available), null);
    assert.equal(matchLocale(null, available), null);
    assert.equal(matchLocale('pt-BR', ['pt', 'pt-BR']), 'pt-BR');
    assert.equal(matchLocale('pt-PT', ['pt', 'pt-BR']), 'pt');
});

test('detectBrowserLanguage picks the first supported browser language', () => {
    assert.equal(detectBrowserLanguage({ languages: ['es-AR', 'en-US'], language: 'es-AR' }, available, 'en'), 'es');
    assert.equal(detectBrowserLanguage({ languages: ['fr-FR', 'es-MX', 'en-US'] }, available, 'en'), 'es');
    assert.equal(detectBrowserLanguage({ language: 'en-GB' }, available, 'en'), 'en');
    assert.equal(detectBrowserLanguage({ languages: ['fr-FR', 'de-DE'], language: 'fr-FR' }, available, 'en'), 'en');
    assert.equal(detectBrowserLanguage({ languages: [], language: 'es' }, available, 'en'), 'es');
    assert.equal(detectBrowserLanguage(null, available, 'en'), 'en');
});
