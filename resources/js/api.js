const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');

function url(path) {
    return `${BASE}${path.replace(/^\//, '')}`;
}

async function request(path, { method = 'GET', body, form } = {}) {
    const target = url(path);
    const opts = { method, headers: { Accept: 'application/json' } };

    if (form) {
        opts.body = form;
    } else if (body !== undefined) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(target, opts);
    } catch {
        throw new Error('No se pudo conectar con el servidor.');
    }

    if (response.status === 204) {
        return null;
    }

    const text = await response.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = text;
    }

    if (!response.ok) {
        let message = (data && data.message) || `Error ${response.status}`;
        if (data && data.errors) {
            const first = Object.values(data.errors)[0];
            if (Array.isArray(first) && first[0]) {
                message = first[0];
            }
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
    listGames: () => request('/api/games'),
    getGame: (id) => request(`/api/games/${id}`),
    createGame: (payload) => request('/api/games', { method: 'POST', body: payload }),
    updateGame: (id, payload) => request(`/api/games/${id}`, { method: 'PATCH', body: payload }),
    deleteGame: (id) => request(`/api/games/${id}`, { method: 'DELETE' }),
    analyze: (payload) => request('/api/analyze', { method: 'POST', body: payload }),
    hint: (payload) => request('/api/tutor/hint', { method: 'POST', body: payload }),
    explain: (payload) => request('/api/tutor/explain', { method: 'POST', body: payload }),
    engineMove: (payload) => request('/api/tutor/engine-move', { method: 'POST', body: payload }),
    chat: (gameId, payload) => request(`/api/games/${gameId}/chat`, { method: 'POST', body: payload }),
    importScreenshot: (form) => request('/api/import/screenshot', { method: 'POST', form }),
};
