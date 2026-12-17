export function createNoneProvider() {
    const payload = {
        mode: 'none',
        authenticated: true,
        user: null,
        registrationEnabled: false,
        registrationAvailable: false,
        bootstrapRequired: false,
        canManageUsers: false,
    };

    return {
        id: 'none',
        protectsApi: false,
        async authenticate() {
            return { user: null, sessionTokenHash: null };
        },
        mountRoutes(app) {
            app.get('/api/auth/me', (_req, res) => {
                res.json({ ...payload });
            });
        },
    };
}
