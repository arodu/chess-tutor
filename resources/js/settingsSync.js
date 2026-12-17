import { watch } from 'vue';
import { api } from './api.js';
import { auth } from './auth.js';
import { applySettings, snapshotSettings, settings } from './settings.js';

let activeUserId = null;
let applyingRemote = false;
let saveTimer = null;
let initialized = false;

function scheduleSave() {
    if (applyingRemote || activeUserId === null || auth.mode === 'none') return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        saveTimer = null;
        if (activeUserId === null || auth.mode === 'none') return;
        try {
            await api.updateSettings(snapshotSettings());
        } catch {
            // Keep local cache; a later change or reload retries.
        }
    }, 350);
}

async function syncForAuth() {
    const userId =
        auth.mode !== 'none' && auth.authenticated && auth.user?.id ? auth.user.id : null;
    if (userId === activeUserId) return;
    activeUserId = userId;
    if (userId === null || auth.mode === 'none') return;

    applyingRemote = true;
    try {
        const response = await api.getSettings();
        if (response?.settings) {
            applySettings(response.settings);
        } else if (auth.user?.role === 'owner') {
            // First device migrating into an authenticated account: keep current local prefs.
            await api.updateSettings(snapshotSettings());
        } else {
            // New member accounts start from defaults instead of inheriting another user's local cache.
            applySettings(null);
            await api.updateSettings(snapshotSettings());
        }
    } catch {
        // Offline or API error: keep the local settings cache.
    } finally {
        applyingRemote = false;
    }
}

export function initSettingsSync() {
    if (initialized) return;
    initialized = true;
    watch(
        () => [auth.mode, auth.authenticated, auth.user?.id],
        () => {
            syncForAuth();
        },
        { immediate: true },
    );
    watch(
        settings,
        () => {
            scheduleSave();
        },
        { deep: true },
    );
}
