import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { AppError } from '../lib/error.js';
import { newToken } from '../lib/ids.js';
import { allowedMimeFor, maxBytesFor, ruleFor } from '../lib/media-kinds.js';

const EXT_BY_MIME = Object.freeze({
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
});

/**
 * Nama berkas dibuat sendiri (tidak memakai nama asli kiriman klien),
 * ekstensi diturunkan dari MIME agar tidak bisa dipakai menaruh .html/.js.
 * @param {string} mimetype
 * @returns {string}
 */
const extensionFor = (mimetype) => EXT_BY_MIME[mimetype] ?? '.bin';

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, config.upload.proofDir);
    },
    filename: (req, file, cb) => {
        cb(null, `${newToken(24)}${extensionFor(file.mimetype)}`);
    },
});

const uploader = multer({
    storage,
    limits: {
        fileSize: config.upload.maxBytes,
        files: 1,
    },
    fileFilter: (req, file, cb) => {
        if (!config.upload.allowedMime.includes(file.mimetype)) {
            cb(AppError.badRequest('Format berkas harus JPG, PNG, WEBP, atau PDF.'));
            return;
        }

        cb(null, true);
    },
});

/**
 * Terima satu berkas pada field "proof".
 * @type {import('express').RequestHandler}
 */
export const uploadProof = (req, res, next) => {
    uploader.single('proof')(req, res, (err) => {
        if (!err) {
            return next();
        }

        if (err instanceof AppError) {
            return next(err);
        }

        if (err.code === 'LIMIT_FILE_SIZE') {
            return next(AppError.badRequest(`Ukuran berkas maksimal ${config.upload.maxBytes / (1024 * 1024)} MB.`));
        }

        return next(AppError.badRequest('Gagal mengunggah berkas.'));
    });
};

/**
 * Path absolut berkas bukti.
 * @param {string} filename
 * @returns {string}
 */
export const proofPath = (filename) => path.join(config.upload.proofDir, path.basename(filename));

/* ------------------------------------------------------------------ *
 * Media undangan (foto, galeri, QRIS, musik, video)
 * ------------------------------------------------------------------ */

const EXT_BY_MEDIA_MIME = Object.freeze({
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/x-mpeg': '.mp3',
    'audio/mp4': '.m4a',
    'video/mp4': '.mp4',
});

/**
 * Nama berkas dibuat sendiri; ekstensi diturunkan dari MIME (bukan nama asli)
 * agar tidak bisa dipakai menaruh .html/.js.
 * @param {string} mimetype
 * @returns {string}
 */
const mediaExtension = (mimetype) => EXT_BY_MEDIA_MIME[mimetype] ?? '.bin';

const mediaStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, config.mediaDir);
    },
    filename: (req, file, cb) => {
        cb(null, `${newToken(24)}${mediaExtension(file.mimetype)}`);
    },
});

/**
 * Terima satu berkas media pada field "file".
 * Jenis ditentukan dari parameter rute (:kind) sehingga MIME & batas ukuran
 * dapat divalidasi sebelum berkas ditulis.
 *
 * @type {import('express').RequestHandler}
 */
export const uploadMedia = (req, res, next) => {
    const kind = String(req.params.kind ?? '');
    const rule = ruleFor(kind);

    if (!rule) {
        next(AppError.notFound('Jenis media tidak dikenal.'));
        return;
    }

    const allowed = allowedMimeFor(kind);
    const maxBytes = maxBytesFor(kind);

    const mediaUploader = multer({
        storage: mediaStorage,
        limits: { fileSize: maxBytes, files: 1 },
        fileFilter: (innerReq, file, cb) => {
            if (!allowed.includes(file.mimetype)) {
                return cb(AppError.badRequest(`Format berkas tidak didukung untuk ${rule.label}. Gunakan: ${allowed.join(', ')}.`));
            }

            return cb(null, true);
        },
    }).single('file');

    mediaUploader(req, res, (err) => {
        if (!err) {
            return next();
        }

        if (err instanceof AppError) {
            return next(err);
        }

        if (err.code === 'LIMIT_FILE_SIZE') {
            return next(AppError.badRequest(`Ukuran berkas maksimal ${Math.round(maxBytes / (1024 * 1024))} MB.`));
        }

        return next(AppError.badRequest('Gagal mengunggah berkas.'));
    });
};
