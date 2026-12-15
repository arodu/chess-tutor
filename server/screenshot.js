import * as ChessHelper from './chess.js';
import { ServiceError } from './errors.js';

export class ScreenshotImporter {
    constructor(llm, config) {
        this.llm = llm;
        this.config = config;
    }

    available() {
        return this.llm.visionAvailable();
    }

    async recognize(imageDataUrl, bottomColor = null, sideToMove = null) {
        if (!this.llm.visionAvailable()) {
            throw new ServiceError(
                'El reconocimiento por visión no está configurado (faltan LLM_BASE_URL y/o LLM_API_KEY).',
            );
        }

        let hints = '';
        if (bottomColor === 'white' || bottomColor === 'black') {
            const side = bottomColor === 'white' ? 'las blancas' : 'las negras';
            hints += `El usuario indica que en el borde inferior del tablero están ${side}.\n`;
        }
        if (sideToMove === 'w' || sideToMove === 'b') {
            const side = sideToMove === 'w' ? 'las blancas' : 'las negras';
            hints += `El usuario indica que mueven ${side}.\n`;
        }

        const prompt = `Sos un experto en reconocimiento de posiciones de ajedrez a partir de capturas de pantalla (Lichess, Chess.com, tableros impresos, etc.).

Analizá la imagen y devolvé la posición en formato FEN. ${hints}
Reglas para el FEN:
- Primer campo: colocación de piezas, 8 filas separadas por "/" desde la fila 8 hasta la fila 1. Piezas blancas en mayúsculas (K Q R B N P), negras en minúsculas (k q r b n p), casillas vacías con números del 1 al 8. Ejemplo de posición inicial: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR.
- Segundo campo: "w" si mueven las blancas o "b" si mueven las negras. Si no es evidente por el reloj, el último movimiento resaltado o el indicador de turno, usá "w".
- Tercer campo: derechos de enroque. Si el rey y las torres están en sus casillas iniciales, asumí los derechos estándar que correspondan (KQkq, o solo los que sigan teniendo sentido); si la posición no es claramente inicial o faltan torres, usá "-".
- Cuarto campo: casilla de captura al paso, o "-" si no estás seguro.
- Quinto campo: contador de medios movimientos, usá "0" si no es visible. Sexto campo: número de jugada completa, usá "1" si no es visible.

Respondé ÚNICAMENTE con un objeto JSON válido, sin markdown, con esta forma exacta:
{"fen":"<FEN completo>","confidence":0.0,"notes":"<observación breve en español, o cadena vacía>","bottom_color":"white|black|unknown"}`;

        const raw = await this.llm.vision(
            imageDataUrl,
            prompt,
            Number(this.config.llm.visionMaxTokens) || 4000,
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
            error =
                rawFen === null
                    ? 'La IA no devolvió una posición reconocible.'
                    : 'El FEN devuelto no es válido; revisalo o corregilo manualmente.';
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
