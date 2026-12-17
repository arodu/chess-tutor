import { createNoneProvider } from './providers/none.js';
import { createPasswordProvider } from './providers/password.js';
import { createCloudflareAccessProvider } from './providers/cloudflareAccess.js';
import { createOidcProvider } from './providers/oidc.js';

export const DEFAULT_AUTH_PROVIDERS = {
    none: createNoneProvider,
    password: createPasswordProvider,
    cloudflare_access: createCloudflareAccessProvider,
    oidc: createOidcProvider,
};

export class AuthManager {
    constructor({
        db,
        config,
        fetchImpl = globalThis.fetch,
        providers = DEFAULT_AUTH_PROVIDERS,
    }) {
        this.db = db;
        this.config = config;
        this.fetchImpl = fetchImpl;
        const requested = config?.auth?.mode || 'none';
        const factory = providers[requested];
        if (!factory) {
            throw new Error(`[chess-tutor] Unknown AUTH_MODE: ${requested}`);
        }
        this.provider =
            typeof factory === 'function' ? factory({ db, config, fetchImpl }) : factory;
        this.mode = this.provider.id || requested;
    }

    get protectsApi() {
        return this.provider.protectsApi !== false && this.mode !== 'none';
    }

    async authenticate(req) {
        return this.provider.authenticate(req);
    }

    mountRoutes(app) {
        this.provider.mountRoutes?.(app);
    }
}

export { createNoneProvider, createPasswordProvider, createCloudflareAccessProvider, createOidcProvider };
