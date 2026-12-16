import { ref } from 'vue';

export const accessExpired = ref(false);

export class AccessSessionError extends Error {
    constructor(message = 'Cloudflare Access session expired.') {
        super(message);
        this.name = 'AccessSessionError';
    }
}

export function isAccessSessionResponse(response) {
    if (!response) return false;
    if (response.type === 'opaqueredirect' || response.status === 0) return true;
    if (response.status >= 300 && response.status < 400) return true;
    if (response.status === 204) return false;

    const headers = response.headers;
    const contentType = String(headers?.get?.('content-type') || '').toLowerCase();
    const authenticate = String(headers?.get?.('www-authenticate') || '').toLowerCase();
    if (authenticate.includes('cloudflare-access')) return true;

    const ok = typeof response.ok === 'boolean'
        ? response.ok
        : response.status >= 200 && response.status < 300;
    if (!ok) {
        if (contentType.includes('application/json')) return false;
        return contentType.includes('text/html') || response.status === 401 || response.status === 403;
    }
    return !contentType.includes('application/json');
}

export function renewSession() {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('reauth', String(Date.now()));
    window.location.replace(url.toString());
}
