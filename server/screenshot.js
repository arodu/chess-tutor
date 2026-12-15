import * as ChessHelper from './chess.js';
import { ServiceError } from './errors.js';
import { t } from './i18n.js';

export class ScreenshotImporter {
    constructor(llm, config) {
        this.llm = llm;
        this.config = config;
    }

    available() {
        return this.llm.visionAvailable();
    }

    async recognize(imageDataUrl, bottomColor = null, sideToMove = null, lang = 'en') {
        if (!this.llm.visionAvailable()) {
            throw new ServiceError(t(lang, 'screenshot.vision_not_configured'));
        }

        let hints = '';
        if (bottomColor === 'white' || bottomColor === 'black') {
            const side = t(lang, bottomColor === 'white' ? 'screenshot.side_white' : 'screenshot.side_black');
            hints += t(lang, 'screenshot.bottom_hint', { side });
        }
        if (sideToMove === 'w' || sideToMove === 'b') {
            const side = t(lang, sideToMove === 'w' ? 'screenshot.side_white' : 'screenshot.side_black');
            hints += t(lang, 'screenshot.side_hint', { side });
        }

        const prompt = t(lang, 'screenshot.prompt', { hints });
        const raw = await this.llm.vision(
            imageDataUrl,
            prompt,
            Number(this.config.llm.visionMaxTokens) || 4000,
            lang,
        );
        const parsed = this.extractJson(raw);

        let rawFen =
            parsed && typeof parsed.fen === 'string' ? parsed.fen.trim() : null;
        if (rawFen === null) {
            rawFen = this.extractFenFromText(raw);
        }

        let confidence = null;
        if (parsed && typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)) {
            confidence = Math.max(0, Math.min(1, parsed.confidence));
        } else if (parsed && typeof parsed.confidence === 'string' && parsed.confidence !== '' && !Number.isNaN(Number(parsed.confidence))) {
            confidence = Math.max(0, Math.min(1, Number(parsed.confidence)));
        }

        const notes = parsed && typeof parsed.notes === 'string' ? parsed.notes.trim() : null;
        const detectedBottom =
            parsed && ['white', 'black'].includes(parsed.bottom_color) ? parsed.bottom_color : null;

        let fen = null;
        let error = null;

        if (rawFen !== null) {
            let candidate = rawFen;
            if (sideToMove === 'w' || sideToMove === 'b') {
                const parts = String(candidate).trim().split(/\s+/);
                if (parts.length === 1) parts.push(sideToMove);
                else if (parts.length >= 2) parts[1] = sideToMove;
                candidate = parts.join(' ');
            }
            fen = ChessHelper.normalizeFen(candidate);
        }

        if (fen === null) {
            error = t(lang, rawFen === null ? 'screenshot.no_position' : 'screenshot.invalid_fen');
        }

        return {
            fen,
            raw_fen: rawFen,
            valid: fen !== null,
            error,
            confidence,
            notes,
            bottom_color: detectedBottom,
            raw,
        };
    }

    extractJson(text) {
        let clean = String(text ?? '').trim();
        clean = clean.replace(/^```(?:json)?\s*/i, '');
        clean = clean.replace(/\s*```$/, '');

        try {
            const decoded = JSON.parse(clean);
            if (decoded && typeof decoded === 'object' && !Array.isArray(decoded)) return decoded;
        } catch {
            // Try to extract a JSON block below.
        }

        const start = clean.indexOf('{');
        const end = clean.lastIndexOf('}');
        if (start !== -1 && end !== -1 && end > start) {
            try {
                const decoded = JSON.parse(clean.slice(start, end + 1));
                if (decoded && typeof decoded === 'object' && !Array.isArray(decoded)) return decoded;
            } catch {
                // Invalid JSON block.
            }
        }

        return null;
    }

    extractFenFromText(text) {
        const match = String(text ?? '').match(
            /[rnbqkpRNBQKP1-8]+(?:\/[rnbqkpRNBQKP1-8]+){7}(?:\s+[wb])?(?:\s+[KQkq-]+)?(?:\s+[a-h1-8-]+)?(?:\s+\d+)?(?:\s+\d+)?/,
        );
        return match ? match[0].trim() : null;
    }
}
