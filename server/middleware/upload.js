import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { AppError } from '../lib/error.js';
import { newToken } from '../lib/ids.js';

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
