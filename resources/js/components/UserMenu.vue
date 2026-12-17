<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronDown, LogOut } from '@lucide/vue';
import { auth, logout } from '../auth.js';

const { t } = useI18n();
const open = ref(false);
const rootEl = ref(null);

const label = computed(() => auth.user?.display_name || auth.user?.email || '');
const initials = computed(() =>
    label.value
        .split(/[\s@._-]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join(''),
);

function close() {
    open.value = false;
}

function toggle() {
    open.value = !open.value;
}

function onClickOutside(event) {
    if (!open.value) return;
    if (rootEl.value && !rootEl.value.contains(event.target)) close();
}

function onKeydown(event) {
    if (event.key === 'Escape' && open.value) close();
}

onMounted(() => {
    document.addEventListener('click', onClickOutside);
    document.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
    document.removeEventListener('click', onClickOutside);
    document.removeEventListener('keydown', onKeydown);
});

async function handleLogout() {
    close();
    await logout();
}
</script>

<template>
    <div v-if="auth.mode !== 'none' && auth.user" ref="rootEl" class="relative">
        <button
            type="button"
            class="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--surface-hover)]"
            :title="label"
            :aria-label="t('auth.account')"
            aria-haspopup="menu"
            :aria-expanded="open"
            @click="toggle"
        >
            <span class="flex h-5 w-5 items-center justify-center rounded-md bg-sky-500/15 text-[10px] font-bold text-[var(--accent)]">
                {{ initials || '?' }}
            </span>
            <ChevronDown class="h-3 w-3" aria-hidden="true" />
        </button>

        <div
            v-if="open"
            class="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1 shadow-2xl"
            role="menu"
            :aria-label="t('auth.account')"
        >
            <div class="px-2.5 py-2">
                <div class="truncate text-xs font-semibold text-[var(--ink-strong)]">{{ label }}</div>
                <div class="truncate text-[11px] text-[var(--muted)]">{{ auth.user.email }}</div>
                <div class="mt-1 text-[10px] uppercase tracking-wide text-[var(--muted-2)]">
                    {{ t(`settings.role_${auth.user.role}`) }}
                </div>
            </div>
            <button
                v-if="auth.mode === 'password' || auth.mode === 'oidc'"
                type="button"
                role="menuitem"
                class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--danger)] transition hover:bg-red-500/10"
                @click="handleLogout"
            >
                <LogOut class="h-3.5 w-3.5" aria-hidden="true" />
                {{ t('auth.logout') }}
            </button>
        </div>
    </div>
</template>
