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
            CREATE TABLE IF NOT EXISTS games (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title VARCHAR NOT NULL,
                source VARCHAR NOT NULL DEFAULT 'manual',
                mode VARCHAR NOT NULL DEFAULT 'study',
                initial_fen VARCHAR NOT NULL,
                fen VARCHAR NOT NULL,
                moves TEXT,
                pgn TEXT,
                orientation VARCHAR NOT NULL DEFAULT 'white',
                engine_level INTEGER NOT NULL DEFAULT 5,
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
        return {
            id: Number(row.id),
            title: row.title,
            source: row.source,
            mode: row.mode,
            initial_fen: row.initial_fen,
            fen: row.fen,
            moves,
            pgn: row.pgn ?? null,
            orientation: row.orientation,
            engine_level: Number(row.engine_level),
            created_at: row.created_at,
            updated_at: row.updated_at,
        };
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

    listGames() {
        const rows = this.db
            .prepare('SELECT * FROM games ORDER BY updated_at DESC, id DESC')
            .all();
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
                move_count: game.moves.length,
                created_at: game.created_at,
                updated_at: game.updated_at,
            };
        });
    }

    getGame(id) {
        const row = this.db.prepare('SELECT * FROM games WHERE id = ?').get(Number(id));
        return this.mapGame(row);
    }

    createGame({ title, source = 'manual', mode = 'study', initial_fen, fen, orientation = 'white', engine_level = 5 }) {
        const now = nowSql();
        const info = this.db
            .prepare(
                `INSERT INTO games (title, source, mode, initial_fen, fen, moves, pgn, orientation, engine_level, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
                title,
                source,
                mode,
                initial_fen,
                fen,
                JSON.stringify([]),
                null,
                orientation,
                Number(engine_level),
                now,
                now,
            );
        return this.getGame(Number(info.lastInsertRowid));
    }

    updateGame(id, fields) {
        const allowed = ['title', 'fen', 'moves', 'pgn', 'orientation', 'engine_level'];
        const sets = [];
        const values = [];

        for (const key of allowed) {
            if (fields[key] === undefined) continue;
            sets.push(`${key} = ?`);
            values.push(key === 'moves' ? JSON.stringify(fields[key] ?? []) : fields[key]);
        }

        sets.push('updated_at = ?');
        values.push(nowSql(), Number(id));

        this.db.prepare(`UPDATE games SET ${sets.join(', ')} WHERE id = ?`).run(...values);
        return this.getGame(Number(id));
    }

    deleteGame(id) {
        const info = this.db.prepare('DELETE FROM games WHERE id = ?').run(Number(id));
        return Number(info.changes) > 0;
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
}
