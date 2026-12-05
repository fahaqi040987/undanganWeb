import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../config.js';
import { AppError } from './error.js';
import { newToken } from './ids.js';

/**
 * Profil normalisasi per jenis media.
 *
 * - `cover`  : isi frame (sisi lebih dipotong), dipakai untuk foto yang
 *              ditampilkan pada bingkai lingkaran/karosel.
 * - `inside` : seluruh gambar dipertahankan, hanya diperkecil.
 *              WAJIB untuk QRIS — crop atau kompresi lossy dapat membuat
 *              kode QR tidak terbaca.
 *
 * `withoutEnlargement` dipakai saat resize agar foto kecil tidak dipaksa
 * membesar (tidak makin buram, hemat penyimpanan).
 */
const PROFILES = Object.freeze({
    // Karosel galeri undangan → 4:5 potret
    gallery: { width: 1080, height: 1350, fit: 'cover', format: 'webp', quality: 82 },
    // Foto utama (layar welcome) → lingkaran
    cover: { width: 1080, height: 1080, fit: 'cover', format: 'webp', quality: 82 },
    // Foto mempelai → lingkaran
    groom_photo: { width: 900, height: 900, fit: 'cover', format: 'webp', quality: 82 },
    bride_photo: { width: 900, height: 900, fit: 'cover', format: 'webp', quality: 82 },
    // QRIS → utuh, lossless
    qris: { width: 1200, height: 1200, fit: 'inside', format: 'png' },
});

/**
 * @param {string} kind
 * @returns {object|null}
 */
export const profileFor = (kind) => PROFILES[String(kind)] ?? null;

/**
 * MIME keluaran per format profil.
 */
const OUTPUT_MIME = Object.freeze({ webp: 'image/webp', png: 'image/png' });

/**
 * @param {string} fileName
 * @returns {string}
 */
const absolute = (fileName) => path.join(config.mediaDir, path.basename(fileName));

/**
 * Apakah berkas perlu dinormalkan?
 *
 * Dipakai skrip backfill agar tidak mengompres ulang gambar yang sudah
 * sesuai — kompresi lossy berulang menurunkan mutu setiap kali dijalankan.
 *
 * @param {{ kind: string, mimeType: string }} row
 * @param {{ width?: number, height?: number }} meta
 * @returns {boolean}
 */
export const needsNormalize = (row, meta) => {
    const profile = profileFor(row.kind);

    if (!profile) {
        return false;
    }

    if (!meta.width || !meta.height) {
        return true;
    }

    if (row.mimeType !== OUTPUT_MIME[profile.format]) {
        return true;
    }

    if (profile.fit === 'cover') {
        const targetRatio = profile.width / profile.height;
        const actualRatio = meta.width / meta.height;

        if (Math.abs(actualRatio - targetRatio) > 0.01) {
            return true;
        }
    }

    // Masih lebih besar dari batas → perlu diperkecil.
    return Math.max(meta.width, meta.height) > Math.max(profile.width, profile.height);
};

/**
 * @param {string|null} fileName
 * @returns {void}
 */
const removeQuietly = (fileName) => {
    if (!fileName) {
        return;
    }

    try {
        fs.unlinkSync(absolute(fileName));
    } catch {
        // berkas sudah tidak ada
    }
};

/**
 * Hitung kotak crop berasio tetap yang muat di dalam gambar sumber,
 * lalu perkecil agar tidak melebihi batas target — tanpa pernah
 * memperbesar (upscale) gambar.
 *
 * `resize({ fit: 'cover', withoutEnlargement: true })` saja tidak cukup:
 * pada foto landscape, Sharp menolak memperbesar tinggi sehingga hasilnya
 * kehilangan rasio target (mis. 1600x900 → 1080x900, bukan 4:5).
 *
 * @param {number} sourceWidth
 * @param {number} sourceHeight
 * @param {number} maxWidth
 * @param {number} maxHeight
 * @returns {{ width: number, height: number }}
 */
const coverBox = (sourceWidth, sourceHeight, maxWidth, maxHeight) => {
    const ratio = maxWidth / maxHeight;

    let width = sourceWidth;
    let height = Math.round(width / ratio);

    if (height > sourceHeight) {
        height = sourceHeight;
        width = Math.round(height * ratio);
    }

    const scale = Math.min(1, maxWidth / width, maxHeight / height);

    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    };
};

/**
 * Normalisasi berkas gambar yang sudah diunggah.
 *
 * - Orientasi EXIF diterapkan (`.rotate()`), foto HP tidak tampil miring.
 * - Metadata EXIF dibuang.
 * - Berkas asli dihapus setelah berkas hasil berhasil dibuat.
 *
 * @param {{ kind: string, fileName: string }} input
 * @returns {Promise<{ fileName: string, mimeType: string, sizeBytes: number, width: number, height: number }|null>}
 *   null bila jenis ini bukan gambar (mis. musik/video).
 */
export const normalizeImage = async ({ kind, fileName }) => {
    const profile = profileFor(kind);

    if (!profile) {
        return null;
    }

    const source = absolute(fileName);

    if (!fs.existsSync(source)) {
        throw AppError.badRequest('Berkas unggahan tidak ditemukan.');
    }

    const extension = profile.format === 'png' ? '.png' : '.webp';
    const outputName = `${newToken(24)}${extension}`;
    const target = absolute(outputName);

    try {
        const meta = await sharp(source, { failOn: 'error' }).metadata();

        // Dimensi setelah orientasi EXIF diterapkan.
        const swapped = (meta.orientation ?? 1) >= 5;
        const sourceWidth = swapped ? meta.height : meta.width;
        const sourceHeight = swapped ? meta.width : meta.height;

        if (!sourceWidth || !sourceHeight) {
            throw new Error('dimensi tidak terbaca');
        }

        const box = profile.fit === 'cover'
            ? coverBox(sourceWidth, sourceHeight, profile.width, profile.height)
            : { width: profile.width, height: profile.height };

        let pipeline = sharp(source, { failOn: 'error' })
            .rotate()
            .resize({
                width: box.width,
                height: box.height,
                fit: profile.fit,
                position: 'center',
                withoutEnlargement: true,
                background: { r: 255, g: 255, b: 255, alpha: 1 },
            });

        pipeline = profile.format === 'png'
            ? pipeline.png({ compressionLevel: 9, palette: false })
            : pipeline.webp({ quality: profile.quality, effort: 4 });

        const info = await pipeline.toFile(target);

        // Hapus berkas asli hanya setelah hasil sukses dibuat.
        removeQuietly(fileName);

        return {
            fileName: outputName,
            mimeType: profile.format === 'png' ? 'image/png' : 'image/webp',
            sizeBytes: info.size,
            width: info.width,
            height: info.height,
        };
    } catch {
        removeQuietly(outputName);
        removeQuietly(fileName);

        throw AppError.badRequest('Gambar tidak dapat diproses. Pastikan berkas benar-benar JPG, PNG, atau WEBP yang valid.');
    }
};
