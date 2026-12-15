import { ServiceError } from './errors.js';
import { t } from './i18n.js';

export class LlmClient {
    constructor(config) {
        this.config = config;
    }

    textAvailable() {
        return this.configured();
    }

    visionAvailable() {
        return this.configured();
    }

    configured() {
        const llm = this.config.llm;
        return (
            typeof llm.baseUrl === 'string' &&
            llm.baseUrl !== '' &&
            typeof llm.apiKey === 'string' &&
            llm.apiKey !== ''
        );
    }

    async chat(messages, model = null, maxTokens = 800, temperature = 0.3, lang = 'en') {
        return this.complete(
            {
                model: model || this.config.llm.model,
                messages,
                max_tokens: maxTokens,
                temperature,
            },
            lang,
        );
    }

    async vision(imageDataUrl, prompt, maxTokens = 1000, lang = 'en') {
        return this.complete(
            {
                model: this.config.llm.visionModel,
                messages: [
                    {
                        role: 'user',
                        content: [
                            { type: 'text', text: prompt },
                            { type: 'image_url', image_url: { url: imageDataUrl } },
                        ],
                    },
                ],
                max_tokens: maxTokens,
                temperature: 0.1,
            },
            lang,
        );
    }

    async complete(payload, lang = 'en') {
        if (!this.configured()) {
            throw new ServiceError(t(lang, 'llm.not_configured'));
        }

        const llm = this.config.llm;
        const url = `${String(llm.baseUrl).replace(/\/+$/, '')}/chat/completions`;
        const timeoutMs = Math.max(1, Number(llm.timeout) || 60) * 1000;
        const fetchImpl = llm.fetch || globalThis.fetch;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        let response;
        try {
            response = await fetchImpl(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${llm.apiKey}`,
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });
        } catch (error) {
            throw new ServiceError(t(lang, 'llm.contact_failed', { message: error.message }));
        } finally {
            clearTimeout(timer);
        }

        const bodyText = await response.text();
        if (!response.ok) {
            const body = String(bodyText || '').slice(0, 300);
            throw new ServiceError(t(lang, 'llm.http_error', { status: response.status, body }));
        }

        let json;
        try {
            json = JSON.parse(bodyText);
        } catch {
            throw new ServiceError(t(lang, 'llm.invalid_response'));
        }

        let content = json?.choices?.[0]?.message?.content;
        if (Array.isArray(content)) {
            const parts = [];
            for (const part of content) {
                if (part && typeof part === 'object' && typeof part.text === 'string') parts.push(part.text);
                else if (typeof part === 'string') parts.push(part);
            }
            content = parts.join('');
        }

        if (typeof content !== 'string' || content.trim() === '') {
            const finishReason = json?.choices?.[0]?.finish_reason;
            console.warn('LLM returned an empty response', {
                model: payload.model ?? null,
                finish_reason: finishReason,
                usage: json?.usage,
            });
            const hint =
                finishReason === 'length' ? t(lang, 'llm.empty_response_hint') : '';
            throw new ServiceError(`${t(lang, 'llm.empty_response')}${hint}`);
        }

        return content.trim();
    }
}
