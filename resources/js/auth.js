import { reactive } from 'vue';
import { api } from './api.js';

export const auth = reactive({
    loading: true,
    mode: 'none',
    authenticated: false,
    user: null,
    registrationEnabled: false,
    registrationAvailable: false,
    bootstrapRequired: false,
    canManageUsers: false,
    providerName: '',
    error: '',
});

function applyAuth(payload = {}) {
    const mode = payload.mode || 'none';
    auth.mode = mode;
    auth.authenticated = payload.authenticated ?? mode === 'none';
    auth.user = payload.user || null;
    auth.registrationEnabled = Boolean(payload.registrationEnabled);
    auth.registrationAvailable = Boolean(payload.registrationAvailable);
    auth.bootstrapRequired = Boolean(payload.bootstrapRequired);
    auth.canManageUsers = Boolean(payload.canManageUsers);
    auth.providerName = payload.providerName || '';
    auth.loading = false;
    auth.error = '';
}

export async function loadAuth() {
    try {
        applyAuth(await api.authMe());
    } catch (error) {
        auth.mode = 'unavailable';
        auth.authenticated = false;
        auth.user = null;
        auth.canManageUsers = false;
        auth.loading = false;
        auth.error = error?.message || '';
    }
    return auth;
}

export async function login(email, password) {
    const data = await api.authLogin({ email, password });
    applyAuth(data);
    return data;
}

export async function register({ name, email, password }) {
    const data = await api.authRegister({ name, email, password });
    applyAuth(data);
    return data;
}

export async function logout() {
    try {
        await api.authLogout();
    } finally {
        auth.authenticated = false;
        auth.user = null;
        auth.canManageUsers = false;
    }
}
