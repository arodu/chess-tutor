<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { LoaderCircle, RefreshCw } from '@lucide/vue';
import BrandIcon from './BrandIcon.vue';
import { auth, login, register } from '../auth.js';

const { t } = useI18n();
const oidcBase = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
const oidcErrorFromUrl =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('auth_error') === 'oidc';

const mode = ref(auth.bootstrapRequired ? 'register' : 'login');
const name = ref('');
const email = ref('');
const password = ref('');
const error = ref('');
const loading = ref(false);

const isCloudflare = computed(() => auth.mode === 'cloudflare_access');
const isUnavailable = computed(() => auth.mode === 'unavailable');
const isOidc = computed(() => auth.mode === 'oidc');
const oidcLoginUrl = computed(() => `${oidcBase}api/auth/oidc/login`);
const showRegister = computed(() => auth.registrationAvailable);

function setMode(next) {
    if (next === 'register' && !showRegister.value) return;
    mode.value = next;
    error.value = '';
}

async function submit() {
    if (loading.value) return;
    error.value = '';
    loading.value = true;
    try {
        if (mode.value === 'register') {
            await register({ name: name.value, email: email.value, password: password.value });
        } else {
            await login(email.value, password.value);
        }
    } catch (e) {
        error.value = e.message || t('auth.loginFailed');
    } finally {
        loading.value = false;
    }
}

function reloadPage() {
    window.location.reload();
}
</script>

<template>
    <div class="flex min-h-screen items-center justify-center px-4 py-8">
        <div class="w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl">
            <div class="flex items-center gap-3">
                <span class="app-brand-mark" aria-hidden="true"><BrandIcon /></span>
                <div class="min-w-0">
                    <h1 class="app-brand-name truncate text-lg font-bold tracking-tight text-[var(--ink-strong)]">
                        {{ t('app.title') }}
                    </h1>
                    <p class="text-xs text-[var(--muted)]">{{ t('app.tagline') }}</p>
                </div>
            </div>

            <template v-if="isCloudflare || isUnavailable">
                <h2 class="mt-5 text-base font-semibold text-[var(--ink-strong)]">
                    {{ isUnavailable ? t('auth.unavailableTitle') : t('auth.cloudflareTitle') }}
                </h2>
                <p class="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                    {{ isUnavailable ? t('auth.unavailableBody') : t('auth.cloudflareBody') }}
                </p>
                <p
                    v-if="isUnavailable && auth.error"
                    class="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-snug text-[var(--danger)]"
                    role="alert"
                >
                    {{ auth.error }}
                </p>
                <button
                    type="button"
                    class="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400"
                    @click="reloadPage"
                >
                    <RefreshCw class="h-4 w-4" aria-hidden="true" />
                    {{ t('auth.reload') }}
                </button>
            </template>

            <template v-else-if="isOidc">
                <h2 class="mt-5 text-base font-semibold text-[var(--ink-strong)]">
                    {{ t('auth.loginTitle') }}
                </h2>
                <p class="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                    {{ t('auth.oidcHint') }}
                </p>
                <p
                    v-if="oidcErrorFromUrl"
                    class="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-snug text-[var(--danger)]"
                    role="alert"
                >
                    {{ t('auth.oidcError') }}
                </p>
                <a
                    :href="oidcLoginUrl"
                    class="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400"
                >
                    {{ t('auth.continueWith', { provider: auth.providerName || 'OIDC' }) }}
                </a>
            </template>

            <template v-else>
                <h2 class="mt-5 text-base font-semibold text-[var(--ink-strong)]">
                    {{ mode === 'register' ? t('auth.registerTitle') : t('auth.loginTitle') }}
                </h2>
                <p class="mt-1 text-xs leading-snug text-[var(--muted)]">{{ t('auth.subtitle') }}</p>
                <p
                    v-if="auth.bootstrapRequired"
                    class="mt-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs leading-snug text-[var(--accent)]"
                >
                    {{ t('auth.bootstrapNote') }}
                </p>

                <div
                    v-if="showRegister"
                    class="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] p-1"
                >
                    <button
                        type="button"
                        class="rounded-lg px-2 py-1.5 text-xs font-semibold transition"
                        :class="
                            mode === 'login'
                                ? 'bg-[var(--surface)] text-[var(--ink-strong)] ring-1 ring-inset ring-[var(--line)]'
                                : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                        "
                        @click="setMode('login')"
                    >
                        {{ t('auth.loginButton') }}
                    </button>
                    <button
                        type="button"
                        class="rounded-lg px-2 py-1.5 text-xs font-semibold transition"
                        :class="
                            mode === 'register'
                                ? 'bg-[var(--surface)] text-[var(--ink-strong)] ring-1 ring-inset ring-[var(--line)]'
                                : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink-strong)]'
                        "
                        @click="setMode('register')"
                    >
                        {{ t('auth.registerButton') }}
                    </button>
                </div>
                <p
                    v-else
                    class="mt-3 text-[11px] leading-snug text-[var(--muted)]"
                >
                    {{ t('auth.registrationDisabledHint') }}
                </p>

                <form class="mt-4 space-y-3" @submit.prevent="submit">
                    <label v-if="mode === 'register'" class="block">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('auth.name') }}</span>
                        <input
                            v-model="name"
                            type="text"
                            autocomplete="name"
                            maxlength="80"
                            :required="mode === 'register'"
                            class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                        />
                    </label>
                    <label class="block">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('auth.email') }}</span>
                        <input
                            v-model="email"
                            type="email"
                            autocomplete="email"
                            required
                            class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                        />
                    </label>
                    <label class="block">
                        <span class="text-xs font-medium text-[var(--ink-muted)]">{{ t('auth.password') }}</span>
                        <input
                            v-model="password"
                            type="password"
                            :autocomplete="mode === 'register' ? 'new-password' : 'current-password'"
                            :minlength="mode === 'register' ? 8 : undefined"
                            required
                            class="mt-1 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--ink-soft)] focus:border-sky-500/60 focus:outline-none"
                        />
                    </label>
                    <p
                        v-if="error"
                        class="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-snug text-[var(--danger)]"
                        role="alert"
                    >
                        {{ error }}
                    </p>
                    <button
                        type="submit"
                        :disabled="loading"
                        class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <LoaderCircle v-if="loading" class="h-4 w-4 animate-spin" aria-hidden="true" />
                        {{
                            loading
                                ? mode === 'register'
                                    ? t('auth.registerLoading')
                                    : t('auth.loginLoading')
                                : mode === 'register'
                                  ? t('auth.registerButton')
                                  : t('auth.loginButton')
                        }}
                    </button>
                </form>
            </template>
        </div>
    </div>
</template>
