import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

/**
 * Tambahkan query `?v=<mtime>` pada setiap <script src="/dist/*.js">.
 *
 * Tujuannya mencegah browser memakai bundle lama dari cache setelah kode
 * diperbarui (mis. HTML baru + JS lama = tombol tertahan di "Loading").
 * Nilai versi diambil dari mtime berkas sehingga berubah otomatis setiap
 * kali bundle di-build ulang.
 *
 * @param {string} html
 * @returns {string}
 */
export const versionScripts = (html) => html.replace(
    /(\ssrc=")(\/dist\/[^"?]+\.js)(")/g,
    (match, prefix, url, suffix) => {
        const absolute = path.join(config.rootDir, url);

        try {
            const { mtimeMs } = fs.statSync(absolute);
            return `${prefix}${url}?v=${Math.floor(mtimeMs).toString(36)}${suffix}`;
        } catch {
            // berkas belum di-build: biarkan apa adanya
            return match;
        }
    },
);
