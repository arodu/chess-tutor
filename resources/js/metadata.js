const PLACEHOLDERS = new Set(['', '?', '??', '???', '????', '-', '????.??.??', '????.??.??']);

export function cleanMetadataText(value) {
    if (value === null || value === undefined) return null;
    const text = String(value).trim();
    if (!text || PLACEHOLDERS.has(text) || /^\?+$/.test(text)) return null;
    return text;
}

export function cleanMetadataInt(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number) : null;
}

export function normalizeMetadataDate(value) {
    const text = cleanMetadataText(value);
    if (!text) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
    const match = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(text);
    if (!match) return null;
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${match[1]}-${match[2]}-${match[3]}`;
}

export function mergeMetadata(...parts) {
    const out = {};
    for (const part of parts) {
        if (!part || typeof part !== 'object' || Array.isArray(part)) continue;
        for (const [key, value] of Object.entries(part)) {
            if (value === undefined || value === null) continue;
            if (typeof value === 'string' && value.trim() === '') continue;
            out[key] = value;
        }
    }
    return out;
}

export function metadataFromPgnHeaders(headers = {}) {
    const meta = {};
    const set = (key, value) => {
        if (value !== null && value !== undefined && value !== '') meta[key] = value;
    };

    set('white', cleanMetadataText(headers.White));
    set('black', cleanMetadataText(headers.Black));
    set('whiteElo', cleanMetadataInt(headers.WhiteElo));
    set('blackElo', cleanMetadataInt(headers.BlackElo));
    set('result', cleanMetadataText(headers.Result) === '*' ? null : cleanMetadataText(headers.Result));
    set('date', normalizeMetadataDate(headers.UTCDate || headers.Date));
    set('event', cleanMetadataText(headers.Event));
    set('site', cleanMetadataText(headers.Site));
    set('round', cleanMetadataText(headers.Round));
    set('timeControl', cleanMetadataText(headers.TimeControl));
    set('variant', cleanMetadataText(headers.Variant));
    set('eco', cleanMetadataText(headers.ECO));
    set('opening', cleanMetadataText(headers.Opening));
    set('termination', cleanMetadataText(headers.Termination));

    const site = cleanMetadataText(headers.Site);
    if (site && /^https?:\/\//i.test(site)) set('url', site);
    const gameId = cleanMetadataText(headers.GameId);
    if (gameId) set('gameId', gameId);
    return meta;
}

export function pgnTitleFromMetadata(metadata = {}, fallback = '') {
    const white = cleanMetadataText(metadata.white);
    const black = cleanMetadataText(metadata.black);
    const event = cleanMetadataText(metadata.event);
    let title;
    if (white && black) {
        title = event ? `${event}: ${white} vs ${black}` : `${white} vs ${black}`;
    } else {
        title = event || fallback;
    }
    return String(title).slice(0, 120);
}

export function formatMetadataDate(metadata = {}, locale = 'en') {
    const date = expectedDate(metadata);
    if (date) {
        const parsed = new Date(`${date}T00:00:00`);
        if (!Number.isNaN(parsed.getTime())) {
            return new Intl.DateTimeFormat(locale, {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
            }).format(parsed);
        }
    }
    if (metadata.year) return String(metadata.year);
    return null;
}

function expectedDate(metadata) {
    const date = cleanMetadataText(metadata.date);
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    const raw = cleanMetadataText(metadata.date);
    if (raw && /^\d{4}\.\d{2}\.\d{2}$/.test(raw)) {
        return normalizeMetadataDate(raw);
    }
    return null;
}
