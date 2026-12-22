import { settings } from './settings.js';
import { i18n } from './i18n/index.js';
import {
    AccessSessionError,
    accessExpired,
    isAccessSessionResponse,
    renewSession,
} from './accessSession.js';

const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

export { AccessSessionError, accessExpired, renewSession };

function url(path) {
    return `${BASE}${path.replace(/^\//, '')}`;
}

function requestHeaders(extra = {}) {
    const headers = {
        Accept: 'application/json',
        'X-App-Language': settings.language,
        'X-Requested-With': 'XMLHttpRequest',
        ...extra,
    };
    return headers;
}

function retryableStatus(status) {
    return status === 408 || status === 425 || status === 429 || status >= 500;
}

function retryDelay(attempt) {
    return Math.min(1500, 250 * 2 ** Math.min(attempt, 3));
}

async function request(path, { method = 'GET', body, form, retries } = {}) {
    const target = url(path);
    const opts = { method, headers: requestHeaders(), redirect: 'manual' };

    if (form) {
        opts.body = form;
    } else if (body !== undefined) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
    }

    const attempts =
        retries ?? (method === 'GET' || method === 'PATCH' ? 3 : 0);
    let response = null;
    let text = '';
    for (let attempt = 0; attempt <= attempts; attempt += 1) {
        try {
            response = await fetch(target, opts);
            if (isAccessSessionResponse(response)) {
                accessExpired.value = true;
                throw new AccessSessionError(i18n.global.t('errors.sessionExpired'));
            }
            accessExpired.value = false;
            if (response.status === 204) return null;
            if (retryableStatus(response.status) && attempt < attempts) {
                try {
                    await response.body?.cancel?.();
                } catch {
                    // Ignore body cancellation errors before retrying.
                }
                await new Promise((resolve) => setTimeout(resolve, retryDelay(attempt)));
                continue;
            }
            text = await response.text();
            break;
        } catch (error) {
            if (error instanceof AccessSessionError) throw error;
            if (attempt >= attempts) {
                throw new Error(i18n.global.t('errors.connection'));
            }
            await new Promise((resolve) => setTimeout(resolve, retryDelay(attempt)));
        }
    }

    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = text;
    }

    if (!response.ok) {
        if (
            response.status === 401 &&
            data?.code === 'auth_required' &&
            typeof window !== 'undefined' &&
            typeof window.dispatchEvent === 'function'
        ) {
            window.dispatchEvent(new CustomEvent('chess-tutor-auth-required'));
        }
        let message =
            data && typeof data === 'object' && data.message ? data.message : '';
        if (!message && data && typeof data === 'object' && data.errors) {
            const first = Object.values(data.errors)[0];
            if (Array.isArray(first) && first[0]) {
                message = first[0];
            }
        }
        if (!message) {
            message =
                response.status >= 500
                    ? i18n.global.t('errors.connection')
                    : `Error ${response.status}`;
        }
        const error = new Error(message);
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}

export const api = {
    health: () => request('/api/health'),
    authMe: () => request('/api/auth/me', { retries: 0 }),
    authLogin: (payload) => request('/api/auth/login', { method: 'POST', body: payload, retries: 0 }),
    authRegister: (payload) =>
        request('/api/auth/register', { method: 'POST', body: payload, retries: 0 }),
    authLogout: () => request('/api/auth/logout', { method: 'POST', retries: 0 }),
    listUsers: () => request('/api/users'),
    createUser: (payload) => request('/api/users', { method: 'POST', body: payload }),
    deleteUser: (id) => request(`/api/users/${id}`, { method: 'DELETE' }),
    resetUserPassword: (id, password) =>
        request(`/api/users/${id}/password`, { method: 'PATCH', body: { password } }),
    getSettings: () => request('/api/settings'),
    updateSettings: (payload) => request('/api/settings', { method: 'PUT', body: payload }),
    listGames: () => request('/api/games'),
    getGame: (id) => request(`/api/games/${id}`),
    createGame: (payload) => request('/api/games', { method: 'POST', body: payload }),
    updateGame: (id, payload) => request(`/api/games/${id}`, { method: 'PATCH', body: payload }),
    deleteGame: (id) => request(`/api/games/${id}`, { method: 'DELETE' }),
    getGameAnalysis: (id) => request(`/api/games/${id}/analysis`),
    getGameAnalysisProgress: (id) =>
        request(`/api/games/${id}/analysis/progress`, { retries: 0 }),
    analyzeGame: (id) =>
        request(`/api/games/${id}/analysis`, { method: 'POST', body: {}, retries: 0 }),
    analyze: (payload) =>
        request('/api/analyze', { method: 'POST', body: payload, retries: 2 }),
    hint: (payload) => request('/api/tutor/hint', { method: 'POST', body: payload, retries: 2 }),
    explain: (payload) =>
        request('/api/tutor/explain', { method: 'POST', body: payload, retries: 2 }),
    engineMove: (payload) =>
        request('/api/tutor/engine-move', { method: 'POST', body: payload, retries: 5 }),
    chat: (gameId, payload) => request(`/api/games/${gameId}/chat`, { method: 'POST', body: payload }),
    chatEphemeral: (payload) =>
        request('/api/chat', { method: 'POST', body: payload, retries: 2 }),
    dailyPuzzle: () => request('/api/puzzles/daily'),
    importScreenshot: (form) => request('/api/import/screenshot', { method: 'POST', form }),
    importRemoteGames: (payload) =>
        request('/api/import/remote', { method: 'POST', body: payload, retries: 2 }),
    searchCatalog: (params = {}) => {
        const search = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
            if (value !== undefined && value !== null && String(value).trim() !== '') {
                search.set(key, String(value));
            }
        }
        const query = search.toString();
        return request(`/api/catalog/search${query ? `?${query}` : ''}`);
    },
    getCatalogGame: (id) => request(`/api/catalog/${id}`),
};
