import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { config } from '../config.js';
import * as schema from './schema.js';

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });

/**
 * Koneksi SQLite dengan pragma yang aman untuk aplikasi web.
 * WAL memungkinkan baca & tulis bersamaan; busy_timeout mencegah SQLITE_BUSY.
 */
export const sqlite = new Database(config.databasePath);

sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');
sqlite.pragma('busy_timeout = 5000');
sqlite.pragma('synchronous = NORMAL');

/**
 * Instance Drizzle ORM.
 */
export const db = drizzle(sqlite, { schema });

/**
 * Cek koneksi database.
 * @returns {{ ok: boolean, error?: string }}
 */
export const ping = () => {
    try {
        sqlite.prepare('select 1 as ok').get();
        return { ok: true };
    } catch (err) {
        return { ok: false, error: err.message };
    }
};

/**
 * Tutup koneksi (untuk graceful shutdown / script).
 * @returns {void}
 */
export const closeDb = () => {
    if (sqlite.open) {
        sqlite.close();
    }
};
