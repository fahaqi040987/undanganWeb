import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

/**
 * Pola berkas yang perlu diberi query versi:
 * - bundle JS hasil build (/dist/*.js)
 * - berkas gambar di /assets/images (ikon, favicon, foto bawaan)
 *
 * Cache-Control untuk /assets sengaja panjang (7 hari) karena isinya stabil.
 * Tanpa query versi, mengganti favicon.png tidak akan terlihat di browser
 * sampai cache kedaluwarsa.
 */
const VERSIONED_ASSET = /(\s(?:src|href)=")(\/(?:dist\/[^"?]+\.js|assets\/images\/[^"?]+\.(?:png|webp|ico)))(")/g;

/**
 * Tambahkan query `?v=<mtime>` pada berkas aset yang dirujuk HTML.
 *
 * Nilai versi diambil dari mtime berkas sehingga otomatis berubah setiap kali
 * berkas diperbarui — browser langsung mengambil versi baru tanpa perlu
 * hard-refresh. Bila berkas belum ada (mis. dist/ belum di-build), tag
 * dibiarkan apa adanya.
 *
 * @param {string} html
 * @returns {string}
 */
export const versionAssets = (html) => html.replace(
    VERSIONED_ASSET,
    (match, prefix, url, suffix) => {
        const absolute = path.join(config.rootDir, url);

        try {
            const { mtimeMs } = fs.statSync(absolute);
            return `${prefix}${url}?v=${Math.floor(mtimeMs).toString(36)}${suffix}`;
        } catch {
            return match;
        }
    },
);
