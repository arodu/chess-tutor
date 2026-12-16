import test from 'node:test';
import assert from 'node:assert/strict';
import { ServiceError } from '../server/errors.js';
import { LlmClient } from '../server/llm.js';

function makeConfig(fetchImpl = null, overrides = {}) {
    return {
        llm: {
            baseUrl: 'http://llm.test/v1/',
            apiKey: 'secret',
            model: 'fast',
            visionModel: 'vision',
            timeout: 5,
            fetch: fetchImpl,
            ...overrides,
        },
    };
}

function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

test('LlmClient reports configuration availability', () => {
    assert.equal(new LlmClient(makeConfig()).textAvailable(), true);
    assert.equal(new LlmClient(makeConfig()).visionAvailable(), true);
    assert.equal(new LlmClient(makeConfig(null, { baseUrl: '' })).textAvailable(), false);
    assert.equal(new LlmClient(makeConfig(null, { apiKey: '' })).visionAvailable(), false);
    assert.equal(new LlmClient({ llm: {} }).textAvailable(), false);
});

test('LlmClient chat sends the expected request and trims the response', async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
        calls.push({ url, options, body: JSON.parse(options.body) });
        return jsonResponse({ choices: [{ message: { content: '  hola  ' } }] });
    };
    const client = new LlmClient(makeConfig(fetchImpl));
    const messages = [{ role: 'user', content: 'ping' }];

    const result = await client.chat(messages);

    assert.equal(result, 'hola');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'http://llm.test/v1/chat/completions');
    assert.equal(calls[0].options.method, 'POST');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer secret');
    assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
    assert.ok(calls[0].options.signal);
    assert.equal(calls[0].body.model, 'fast');
    assert.equal(calls[0].body.messages[0].content, 'ping');
    assert.equal(calls[0].body.max_tokens, 800);
    assert.equal(calls[0].body.temperature, 0.3);
});

test('LlmClient vision builds multimodal content and supports custom model/tokens', async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
        calls.push({ url, options, body: JSON.parse(options.body) });
        return jsonResponse({ choices: [{ message: { content: 'ok' } }] });
    };
    const client = new LlmClient(makeConfig(fetchImpl));

    const result = await client.vision('data:image/png;base64,abc', 'describe', 256, 'es');

    assert.equal(result, 'ok');
    const body = calls[0].body;
    assert.equal(body.model, 'vision');
    assert.equal(body.max_tokens, 256);
    assert.equal(body.temperature, 0.1);
    assert.equal(body.messages[0].content[0].type, 'text');
    assert.equal(body.messages[0].content[0].text, 'describe');
    assert.equal(body.messages[0].content[1].type, 'image_url');
    assert.equal(body.messages[0].content[1].image_url.url, 'data:image/png;base64,abc');
});

test('LlmClient joins array content parts', async () => {
    const fetchImpl = async () =>
        jsonResponse({
            choices: [
                {
                    message: {
                        content: [
                            { type: 'text', text: 'Hola ' },
                            'mundo',
                            { text: '!' },
                            { ignored: true },
                        ],
                    },
                },
            ],
        });
    const client = new LlmClient(makeConfig(fetchImpl));
    assert.equal(await client.chat([{ role: 'user', content: 'x' }]), 'Hola mundo!');
});

test('LlmClient fails cleanly when not configured', async () => {
    const client = new LlmClient(makeConfig(null, { baseUrl: '', apiKey: '' }));
    await assert.rejects(
        () => client.chat([{ role: 'user', content: 'x' }]),
        (error) => {
            assert.ok(error instanceof ServiceError);
            assert.equal(error.status, 503);
            return true;
        },
    );
});

test('LlmClient wraps network, HTTP, invalid JSON and empty responses', async (t) => {
    t.mock.method(console, 'warn', () => {});

    const networkError = new LlmClient(
        makeConfig(async () => {
            throw new Error('network down');
        }),
    );
    await assert.rejects(
        () => networkError.chat([{ role: 'user', content: 'x' }]),
        (error) => {
            assert.ok(error instanceof ServiceError);
            assert.match(error.message, /network down/);
            return true;
        },
    );

    const httpError = new LlmClient(
        makeConfig(async () => new Response('boom', { status: 500 })),
    );
    await assert.rejects(
        () => httpError.chat([{ role: 'user', content: 'x' }]),
        (error) => {
            assert.ok(error instanceof ServiceError);
            assert.match(error.message, /500/);
            assert.match(error.message, /boom/);
            return true;
        },
    );

    const invalidJson = new LlmClient(makeConfig(async () => new Response('not json', { status: 200 })));
    await assert.rejects(
        () => invalidJson.chat([{ role: 'user', content: 'x' }]),
        (error) => {
            assert.ok(error instanceof ServiceError);
            assert.match(error.message, /invalid/i);
            return true;
        },
    );

    const emptyLength = new LlmClient(
        makeConfig(async () =>
            jsonResponse({
                choices: [{ message: { content: '   ' }, finish_reason: 'length' }],
            }),
        ),
    );
    await assert.rejects(
        () => emptyLength.chat([{ role: 'user', content: 'x' }]),
        (error) => {
            assert.ok(error instanceof ServiceError);
            assert.ok(error.message.length > 0);
            return true;
        },
    );

    const missingChoices = new LlmClient(makeConfig(async () => jsonResponse({})));
    await assert.rejects(
        () => missingChoices.chat([{ role: 'user', content: 'x' }]),
        (error) => {
            assert.ok(error instanceof ServiceError);
            return true;
        },
    );
});
