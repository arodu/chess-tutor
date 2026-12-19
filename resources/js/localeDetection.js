export function matchLocale(candidate, availableCodes) {
    if (typeof candidate !== 'string' || !Array.isArray(availableCodes)) return null;
    const normalized = candidate.trim().toLowerCase().replace(/_/g, '-');
    if (!normalized) return null;
    const exact = availableCodes.find((code) => String(code).toLowerCase() === normalized);
    if (exact) return exact;
    const base = normalized.split('-')[0];
    return (
        availableCodes.find((code) => String(code).toLowerCase() === base) || null
    );
}

export function detectBrowserLanguage(
    navigatorLike = typeof navigator !== 'undefined' ? navigator : null,
    availableCodes = [],
    defaultLocale = 'en',
) {
    const candidates = [];
    if (navigatorLike && Array.isArray(navigatorLike.languages)) {
        candidates.push(...navigatorLike.languages);
    }
    if (navigatorLike && typeof navigatorLike.language === 'string') {
        candidates.push(navigatorLike.language);
    }
    for (const candidate of candidates) {
        const matched = matchLocale(candidate, availableCodes);
        if (matched) return matched;
    }
    return defaultLocale;
}
