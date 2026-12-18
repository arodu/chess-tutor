import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function nowSql(date = new Date()) {
    return date.toISOString().slice(0, 19).replace('T', ' ');
}

export class ChessDb {
    constructor(filePath) {
        this.filePath = filePath;
        if (filePath !== ':memory:') {
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
        }

        this.db = new DatabaseSync(filePath);
        this.db.exec('PRAGMA foreign_keys = ON');
        if (filePath !== ':memory:') {
            try {
                this.db.exec('PRAGMA journal_mode = WAL');
            } catch {
                // Some filesystems do not support WAL.
            }
        }

        this.db.exec(`
            CREATE TABLE IF NOT EXISTS auth_users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email VARCHAR NOT NULL UNIQUE,
                display_name VARCHAR NOT NULL,
                password_hash TEXT,
                role VARCHAR NOT NULL DEFAULT 'member',
                created_at DATETIME,
                updated_at DATETIME
            );

            CREATE TABLE IF NOT EXISTS auth_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
                token_hash VARCHAR NOT NULL UNIQUE,
                created_at DATETIME,
                expires_at DATETIME
            );

            CREATE TABLE IF NOT EXISTS user_settings (
                user_id INTEGER PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
                settings TEXT NOT NULL,
                updated_at DATETIME
            );

            CREATE TABLE IF NOT EXISTS auth_states (
                provider VARCHAR NOT NULL,
                state VARCHAR NOT NULL,
                payload TEXT NOT NULL,
                expires_at DATETIME NOT NULL,
                PRIMARY KEY (provider, state)
            );

            CREATE TABLE IF NOT EXISTS games (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER REFERENCES auth_users(id) ON DELETE CASCADE,
                title VARCHAR NOT NULL,
                source VARCHAR NOT NULL DEFAULT 'manual',
                mode VARCHAR NOT NULL DEFAULT 'study',
                initial_fen VARCHAR NOT NULL,
                fen VARCHAR NOT NULL,
                moves TEXT,
                pgn TEXT,
                orientation VARCHAR NOT NULL DEFAULT 'white',
                engine_level INTEGER NOT NULL DEFAULT 5,
                variations TEXT,
                metadata TEXT,
                created_at DATETIME,
                updated_at DATETIME
            );

            CREATE TABLE IF NOT EXISTS tutor_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
                role VARCHAR NOT NULL,
                content TEXT NOT NULL,
                fen VARCHAR,
                created_at DATETIME,
                updated_at DATETIME
            );

            CREATE TABLE IF NOT EXISTS catalog_games (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                hash TEXT NOT NULL UNIQUE,
                title VARCHAR,
                white VARCHAR,
                black VARCHAR,
                white_elo INTEGER,
                black_elo INTEGER,
                event VARCHAR,
                site VARCHAR,
                round VARCHAR,
                date VARCHAR,
                year INTEGER,
                result VARCHAR,
                eco VARCHAR,
                opening VARCHAR,
                time_control VARCHAR,
                variant VARCHAR,
                tags TEXT,
                pgn TEXT NOT NULL,
                move_count INTEGER NOT NULL DEFAULT 0,
                source VARCHAR,
                source_url VARCHAR,
                search_text TEXT,
                created_at DATETIME,
                updated_at DATETIME
            );

            CREATE INDEX IF NOT EXISTS idx_catalog_year ON catalog_games(year);
            CREATE INDEX IF NOT EXISTS idx_catalog_result ON catalog_games(result);
            CREATE INDEX IF NOT EXISTS idx_catalog_white ON catalog_games(white);
            CREATE INDEX IF NOT EXISTS idx_catalog_black ON catalog_games(black);
            CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
            CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);
        `);

        const columns = this.db.prepare('PRAGMA table_info(games)').all().map((column) => column.name);
        if (!columns.includes('variations')) {
            this.db.exec('ALTER TABLE games ADD COLUMN variations TEXT');
        }
        if (!columns.includes('metadata')) {
            this.db.exec('ALTER TABLE games ADD COLUMN metadata TEXT');
        }
        if (!columns.includes('user_id')) {
            this.db.exec('ALTER TABLE games ADD COLUMN user_id INTEGER REFERENCES auth_users(id) ON DELETE CASCADE');
        }

        // Older deployments may already have a `users`/`sessions` table from another
        // application (for example Laravel) in the same SQLite database. Rebuild our
        // auth tables if they were created with foreign keys pointing at that table.
        for (const table of ['auth_sessions', 'user_settings']) {
            const foreignKeys = this.db.prepare(`PRAGMA foreign_key_list(${table})`).all();
            const wrongTarget = foreignKeys.some((fk) => fk.from === 'user_id' && fk.table !== 'auth_users');
            if (!wrongTarget) continue;
            if (table === 'auth_sessions') {
                this.db.exec(`
                    DROP TABLE auth_sessions;
                    CREATE TABLE auth_sessions (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        user_id INTEGER NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
                        token_hash VARCHAR NOT NULL UNIQUE,
                        created_at DATETIME,
                        expires_at DATETIME
                    );
                    CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
                    CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);
                `);
            } else {
                this.db.exec(`
                    DROP TABLE user_settings;
                    CREATE TABLE user_settings (
                        user_id INTEGER PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
                        settings TEXT NOT NULL,
                        updated_at DATETIME
                    );
                `);
            }
        }

        const gameForeignKeys = this.db.prepare('PRAGMA foreign_key_list(games)').all();
        const wrongGameOwner = gameForeignKeys.some(
            (fk) => fk.from === 'user_id' && fk.table !== 'auth_users',
        );
        if (wrongGameOwner) {
            this.db.exec('PRAGMA foreign_keys = OFF');
            try {
                this.db.exec(`
                    BEGIN IMMEDIATE;
                    CREATE TABLE games_auth_migrated (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        user_id INTEGER REFERENCES auth_users(id) ON DELETE CASCADE,
                        title VARCHAR NOT NULL,
                        source VARCHAR NOT NULL DEFAULT 'manual',
                        mode VARCHAR NOT NULL DEFAULT 'study',
                        initial_fen VARCHAR NOT NULL,
                        fen VARCHAR NOT NULL,
                        moves TEXT,
                        pgn TEXT,
                        orientation VARCHAR NOT NULL DEFAULT 'white',
                        engine_level INTEGER NOT NULL DEFAULT 5,
                        variations TEXT,
                        metadata TEXT,
                        created_at DATETIME,
                        updated_at DATETIME
                    );
                    INSERT INTO games_auth_migrated (
                        id, user_id, title, source, mode, initial_fen, fen, moves, pgn,
                        orientation, engine_level, variations, metadata, created_at, updated_at
                    )
                    SELECT
                        id, user_id, title, source, mode, initial_fen, fen, moves, pgn,
                        orientation, engine_level, variations, metadata, created_at, updated_at
                    FROM games;
                    DROP TABLE games;
                    ALTER TABLE games_auth_migrated RENAME TO games;
                    COMMIT;
                `);
            } catch (error) {
                try {
                    this.db.exec('ROLLBACK');
                } catch {
                    // Ignore rollback errors.
                }
                throw error;
            } finally {
                this.db.exec('PRAGMA foreign_keys = ON');
            }
        }

        this.db.exec(`
            CREATE INDEX IF NOT EXISTS idx_games_user ON games(user_id);

            CREATE TABLE IF NOT EXISTS game_analyses (
                game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
                fingerprint TEXT NOT NULL,
                analysis TEXT NOT NULL,
                updated_at DATETIME
            );
        `);
    }

    close() {
        try {
            this.db.close();
        } catch {
            // Ignore.
        }
    }

    mapGame(row) {
        if (!row) return null;
        let moves = [];
        try {
            const parsed = JSON.parse(row.moves ?? '[]');
            moves = Array.isArray(parsed) ? parsed : [];
        } catch {
            moves = [];
        }
        let variations = [];
        try {
            const parsed = JSON.parse(row.variations ?? '[]');
            variations = Array.isArray(parsed) ? parsed : [];
        } catch {
            variations = [];
        }
        let metadata = {};
        try {
            const parsed = JSON.parse(row.metadata ?? '{}');
            metadata = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
            metadata = {};
        }
        return {
            id: Number(row.id),
            title: row.title,
            source: row.source,
            mode: row.mode,
            initial_fen: row.initial_fen,
            fen: row.fen,
            moves,
            variations,
            metadata,
            pgn: row.pgn ?? null,
            orientation: row.orientation,
            engine_level: Number(row.engine_level),
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    }

    mapUser(row) {
        if (!row) return null;
        return {
            id: Number(row.id),
            email: row.email,
            display_name: row.display_name,
            role: row.role,
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    }

    countUsers() {
        const row = this.db.prepare('SELECT COUNT(*) AS count FROM auth_users').get();
        return Number(row?.count ?? 0);
    }

    listUsers() {
        const rows = this.db.prepare('SELECT * FROM auth_users ORDER BY id ASC').all();
        return rows.map((row) => this.mapUser(row));
    }

    getUser(id) {
        const row = this.db.prepare('SELECT * FROM auth_users WHERE id = ?').get(Number(id));
        return this.mapUser(row);
    }

    getUserByEmail(email) {
        const row = this.db
            .prepare('SELECT * FROM auth_users WHERE email = ?')
            .get(String(email ?? '').trim().toLowerCase());
        return this.mapUser(row);
    }

    getUserAuthByEmail(email) {
        const row = this.db
            .prepare('SELECT * FROM auth_users WHERE email = ?')
            .get(String(email ?? '').trim().toLowerCase());
        if (!row) return null;
        return { ...this.mapUser(row), password_hash: row.password_hash ?? null };
    }

    createUser({ email, displayName, passwordHash = null, role = 'member' }) {
        const now = nowSql();
        const normalizedEmail = String(email ?? '').trim().toLowerCase();
        const name = String(displayName ?? '').trim() || normalizedEmail.split('@')[0];
        const info = this.db
            .prepare(
                `INSERT INTO auth_users (email, display_name, password_hash, role, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
            )
            .run(normalizedEmail, name, passwordHash, role, now, now);
        return this.getUser(Number(info.lastInsertRowid));
    }

    updateUserPassword(id, passwordHash) {
        this.db
            .prepare('UPDATE auth_users SET password_hash = ?, updated_at = ? WHERE id = ?')
            .run(passwordHash, nowSql(), Number(id));
        return this.getUser(id);
    }

    deleteUser(id) {
        const info = this.db.prepare('DELETE FROM auth_users WHERE id = ?').run(Number(id));
        return Number(info.changes) > 0;
    }

    deleteUserSessions(userId) {
        this.db.prepare('DELETE FROM auth_sessions WHERE user_id = ?').run(Number(userId));
    }

    createSession(userId, tokenHash, expiresAt) {
        this.deleteExpiredSessions();
        const now = nowSql();
        const expires = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
        const info = this.db
            .prepare(
                `INSERT INTO auth_sessions (user_id, token_hash, created_at, expires_at)
                 VALUES (?, ?, ?, ?)`,
            )
            .run(Number(userId), tokenHash, now, nowSql(expires));
        return Number(info.lastInsertRowid);
    }

    getSessionUser(tokenHash) {
        const row = this.db
            .prepare(
                `SELECT u.*
                 FROM auth_sessions s
                 JOIN auth_users u ON u.id = s.user_id
                 WHERE s.token_hash = ? AND s.expires_at > ?`,
            )
            .get(String(tokenHash ?? ''), nowSql());
        return this.mapUser(row);
    }

    deleteSession(tokenHash) {
        this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(String(tokenHash ?? ''));
    }

    deleteExpiredSessions() {
        this.db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(nowSql());
    }

    claimLegacyGames(userId) {
        const info = this.db
            .prepare('UPDATE games SET user_id = ? WHERE user_id IS NULL')
            .run(Number(userId));
        return Number(info.changes);
    }

    getUserSettings(userId) {
        const row = this.db
            .prepare('SELECT settings FROM user_settings WHERE user_id = ?')
            .get(Number(userId));
        if (!row) return null;
        try {
            const parsed = JSON.parse(row.settings);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
        } catch {
            return null;
        }
    }

    saveUserSettings(userId, settings) {
        const now = nowSql();
        this.db
            .prepare(
                `INSERT INTO user_settings (user_id, settings, updated_at)
                 VALUES (?, ?, ?)
                 ON CONFLICT(user_id) DO UPDATE SET settings = excluded.settings, updated_at = excluded.updated_at`,
            )
            .run(Number(userId), JSON.stringify(settings ?? {}), now);
        return this.getUserSettings(userId);
    }

    saveAuthState(provider, state, payload, expiresAt) {
        this.db.prepare('DELETE FROM auth_states WHERE expires_at <= ?').run(nowSql());
        const expires = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
        this.db
            .prepare(
                `INSERT OR REPLACE INTO auth_states (provider, state, payload, expires_at)
                 VALUES (?, ?, ?, ?)`,
            )
            .run(String(provider), String(state), JSON.stringify(payload ?? {}), nowSql(expires));
    }

    consumeAuthState(provider, state) {
        const row = this.db
            .prepare(
                'SELECT * FROM auth_states WHERE provider = ? AND state = ? AND expires_at > ?',
            )
            .get(String(provider), String(state), nowSql());
        this.db
            .prepare('DELETE FROM auth_states WHERE provider = ? AND state = ?')
            .run(String(provider), String(state));
        if (!row) return null;
        try {
            const parsed = JSON.parse(row.payload);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
        } catch {
            return null;
        }
    }

    mapMessage(row) {
        if (!row) return null;
        return {
            id: Number(row.id),
            game_id: Number(row.game_id),
            role: row.role,
            content: row.content,
            fen: row.fen ?? null,
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
    }

    listGames(userId = undefined) {
        const rows =
            userId === undefined
                ? this.db.prepare('SELECT * FROM games ORDER BY updated_at DESC, id DESC').all()
                : this.db
                      .prepare('SELECT * FROM games WHERE user_id = ? ORDER BY updated_at DESC, id DESC')
                      .all(Number(userId));
        return rows.map((row) => {
            const game = this.mapGame(row);
            return {
                id: game.id,
                title: game.title,
                source: game.source,
                mode: game.mode,
                orientation: game.orientation,
                engine_level: game.engine_level,
                fen: game.fen,
                metadata: game.metadata,
                move_count: game.moves.length,
                created_at: game.created_at,
                updated_at: game.updated_at,
            };
        });
    }

    getGame(id, userId = undefined) {
        const row =
            userId === undefined
                ? this.db.prepare('SELECT * FROM games WHERE id = ?').get(Number(id))
                : this.db
                      .prepare('SELECT * FROM games WHERE id = ? AND user_id = ?')
                      .get(Number(id), Number(userId));
        return this.mapGame(row);
    }

    createGame({
        userId = null,
        title,
        source = 'manual',
        mode = 'study',
        initial_fen,
        fen,
        moves = [],
        variations = [],
        metadata = {},
        pgn = null,
        orientation = 'white',
        engine_level = 5,
    }) {
        const now = nowSql();
        const info = this.db
            .prepare(
                `INSERT INTO games (user_id, title, source, mode, initial_fen, fen, moves, pgn, orientation, engine_level, variations, metadata, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
                userId === null || userId === undefined ? null : Number(userId),
                title,
                source,
                mode,
                initial_fen,
                fen,
                JSON.stringify(Array.isArray(moves) ? moves : []),
                pgn,
                orientation,
                Number(engine_level),
                JSON.stringify(Array.isArray(variations) ? variations : []),
                JSON.stringify(
                    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
                        ? metadata
                        : {},
                ),
                now,
                now,
            );
        return this.getGame(
            Number(info.lastInsertRowid),
            userId === null || userId === undefined ? undefined : userId,
        );
    }

    updateGame(id, fields, userId = undefined) {
        const allowed = [
            'title',
            'fen',
            'moves',
            'variations',
            'metadata',
            'pgn',
            'orientation',
            'engine_level',
        ];
        const sets = [];
        const values = [];

        for (const key of allowed) {
            if (fields[key] === undefined) continue;
            sets.push(`${key} = ?`);
            values.push(
                key === 'moves' || key === 'variations'
                    ? JSON.stringify(fields[key] ?? [])
                    : key === 'metadata'
                      ? JSON.stringify(fields[key] ?? {})
                      : fields[key],
            );
        }

        sets.push('updated_at = ?');
        values.push(nowSql(), Number(id));
        if (userId !== undefined) values.push(Number(userId));

        const where = userId === undefined ? 'WHERE id = ?' : 'WHERE id = ? AND user_id = ?';
        this.db.prepare(`UPDATE games SET ${sets.join(', ')} ${where}`).run(...values);
        return this.getGame(Number(id), userId);
    }

    deleteGame(id, userId = undefined) {
        const info =
            userId === undefined
                ? this.db.prepare('DELETE FROM games WHERE id = ?').run(Number(id))
                : this.db
                      .prepare('DELETE FROM games WHERE id = ? AND user_id = ?')
                      .run(Number(id), Number(userId));
        return Number(info.changes) > 0;
    }

    getGameAnalysis(gameId) {
        const row = this.db
            .prepare('SELECT * FROM game_analyses WHERE game_id = ?')
            .get(Number(gameId));
        if (!row) return null;
        let analysis = null;
        try {
            const parsed = JSON.parse(row.analysis);
            analysis = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
        } catch {
            analysis = null;
        }
        if (!analysis) return null;
        return {
            game_id: Number(row.game_id),
            fingerprint: row.fingerprint,
            analysis,
            updated_at: row.updated_at,
        };
    }

    saveGameAnalysis(gameId, fingerprint, analysis) {
        const now = nowSql();
        this.db
            .prepare(
                `INSERT INTO game_analyses (game_id, fingerprint, analysis, updated_at)
                 VALUES (?, ?, ?, ?)
                 ON CONFLICT(game_id) DO UPDATE SET
                    fingerprint = excluded.fingerprint,
                    analysis = excluded.analysis,
                    updated_at = excluded.updated_at`,
            )
            .run(Number(gameId), String(fingerprint), JSON.stringify(analysis ?? {}), now);
        return this.getGameAnalysis(gameId);
    }

    listMessages(gameId) {
        const rows = this.db
            .prepare('SELECT * FROM tutor_messages WHERE game_id = ? ORDER BY id ASC')
            .all(Number(gameId));
        return rows.map((row) => this.mapMessage(row));
    }

    addMessage(gameId, role, content, fen = null) {
        const now = nowSql();
        const info = this.db
            .prepare(
                `INSERT INTO tutor_messages (game_id, role, content, fen, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?)`,
            )
            .run(Number(gameId), role, content, fen, now, now);
        const row = this.db
            .prepare('SELECT * FROM tutor_messages WHERE id = ?')
            .get(Number(info.lastInsertRowid));
        return this.mapMessage(row);
    }

    deleteMessage(id) {
        this.db.prepare('DELETE FROM tutor_messages WHERE id = ?').run(Number(id));
    }

    countCatalog() {
        const row = this.db.prepare('SELECT COUNT(*) AS count FROM catalog_games').get();
        return Number(row?.count ?? 0);
    }

    mapCatalogItem(row, includePgn = false) {
        if (!row) return null;
        const metadata = {};
        const set = (key, value) => {
            if (value !== null && value !== undefined && value !== '') metadata[key] = value;
        };
        set('white', row.white);
        set('black', row.black);
        set('whiteElo', row.white_elo !== null ? Number(row.white_elo) : null);
        set('blackElo', row.black_elo !== null ? Number(row.black_elo) : null);
        set('result', row.result);
        set('date', row.date);
        set('year', row.year !== null && row.year !== undefined ? Number(row.year) : null);
        set('event', row.event);
        set('site', row.site);
        set('round', row.round);
        set('eco', row.eco);
        set('opening', row.opening);
        set('timeControl', row.time_control);
        set('variant', row.variant);
        set('platform', 'catalog');
        set('sourceName', row.source);
        set('url', row.source_url);

        let tags = [];
        try {
            const parsed = JSON.parse(row.tags ?? '[]');
            tags = Array.isArray(parsed) ? parsed : [];
        } catch {
            tags = [];
        }

        const item = {
            id: Number(row.id),
            title: row.title,
            source: row.source,
            source_url: row.source_url ?? null,
            move_count: Number(row.move_count ?? 0),
            tags,
            metadata,
        };
        if (includePgn) item.pgn = row.pgn;
        return item;
    }

    upsertCatalogGame(record) {
        const existing = this.db
            .prepare('SELECT id FROM catalog_games WHERE hash = ?')
            .get(record.hash);
        const now = nowSql();
        if (existing) {
            this.db
                .prepare(
                    `UPDATE catalog_games SET
                        title = ?, white = ?, black = ?, white_elo = ?, black_elo = ?,
                        event = ?, site = ?, round = ?, date = ?, year = ?, result = ?,
                        eco = ?, opening = ?, time_control = ?, variant = ?, tags = ?,
                        pgn = ?, move_count = ?, source = ?, source_url = ?,
                        search_text = ?, updated_at = ?
                     WHERE id = ?`,
                )
                .run(
                    record.title,
                    record.white,
                    record.black,
                    record.white_elo,
                    record.black_elo,
                    record.event,
                    record.site,
                    record.round,
                    record.date,
                    record.year,
                    record.result,
                    record.eco,
                    record.opening,
                    record.time_control,
                    record.variant,
                    JSON.stringify(Array.isArray(record.tags) ? record.tags : []),
                    record.pgn,
                    Number(record.move_count ?? 0),
                    record.source,
                    record.source_url,
                    record.search_text,
                    now,
                    existing.id,
                );
            return { id: Number(existing.id), created: false };
        }

        const info = this.db
            .prepare(
                `INSERT INTO catalog_games (
                    hash, title, white, black, white_elo, black_elo, event, site, round,
                    date, year, result, eco, opening, time_control, variant, tags, pgn,
                    move_count, source, source_url, search_text, created_at, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
                record.hash,
                record.title,
                record.white,
                record.black,
                record.white_elo,
                record.black_elo,
                record.event,
                record.site,
                record.round,
                record.date,
                record.year,
                record.result,
                record.eco,
                record.opening,
                record.time_control,
                record.variant,
                JSON.stringify(Array.isArray(record.tags) ? record.tags : []),
                record.pgn,
                Number(record.move_count ?? 0),
                record.source,
                record.source_url,
                record.search_text,
                now,
                now,
            );
        return { id: Number(info.lastInsertRowid), created: true };
    }

    getCatalogGame(id) {
        const row = this.db.prepare('SELECT * FROM catalog_games WHERE id = ?').get(Number(id));
        return this.mapCatalogItem(row, true);
    }

    searchCatalog({ q = '', year = null, result = null, source = null, limit = 20, offset = 0 } = {}) {
        const conditions = [];
        const params = [];
        const tokens = String(q ?? '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 8);

        for (const token of tokens) {
            const escaped = token.replace(/[\\%_]/g, (ch) => `\\${ch}`);
            conditions.push("search_text LIKE ? ESCAPE '\\'");
            params.push(`%${escaped}%`);
        }
        if (year !== null && year !== undefined && year !== '') {
            conditions.push('year = ?');
            params.push(Number(year));
        }
        if (result) {
            conditions.push('result = ?');
            params.push(String(result));
        }
        if (source) {
            conditions.push('source = ?');
            params.push(String(source));
        }

        const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const totalRow = this.db
            .prepare(`SELECT COUNT(*) AS count FROM catalog_games ${where}`)
            .get(...params);
        const total = Number(totalRow?.count ?? 0);
        const rows = this.db
            .prepare(
                `SELECT * FROM catalog_games ${where}
                 ORDER BY COALESCE(year, 0) DESC, id ASC
                 LIMIT ? OFFSET ?`,
            )
            .all(...params, Number(limit), Number(offset));

        return {
            total,
            limit: Number(limit),
            offset: Number(offset),
            items: rows.map((row) => this.mapCatalogItem(row, false)),
        };
    }
}
