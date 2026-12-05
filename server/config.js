import fs from 'node:fs';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';

export const rootDir = process.cwd();

loadEnv({ path: path.join(rootDir, '.env'), quiet: true });

/**
 * @param {string|undefined} value
 * @param {boolean} fallback
 * @returns {boolean}
 */
const toBool = (value, fallback) => {
    if (value === undefined || value === '') {
        return fallback;
    }

    return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

/**
 * @param {string|undefined} value
 * @param {number} fallback
 * @returns {number}
 */
const toInt = (value, fallback) => {
    const num = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(num) ? num : fallback;
};

/**
 * @param {string|undefined} value
 * @param {string} fallback
 * @returns {string}
 */
const toStr = (value, fallback = '') => {
    const trimmed = String(value ?? '').trim();
    return trimmed.length > 0 ? trimmed : fallback;
};

const nodeEnv = toStr(process.env.NODE_ENV, 'development');
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const jwtSecret = toStr(process.env.JWT_SECRET);

/**
 * Nilai yang sudah diketahui publik (ada di .env.example / kode).
 * Panjangnya > 32 sehingga lolos cek panjang, tetapi TIDAK aman.
 */
const PUBLIC_SECRETS = new Set([
    'ubah-ini-di-production-minimal-32-karakter',
    'dev-only-secret-jangan-dipakai-production-32',
]);

const isPlaceholderSecret = PUBLIC_SECRETS.has(jwtSecret);

if (isProd && (jwtSecret.length < 32 || isPlaceholderSecret)) {
    throw new Error('JWT_SECRET wajib diganti dengan nilai acak minimal 32 karakter saat NODE_ENV=production. Jalankan: openssl rand -hex 32');
}

if (!isProd && (jwtSecret.length < 32 || isPlaceholderSecret)) {
    console.warn('[config] JWT_SECRET masih placeholder/kosong. Aman untuk development, WAJIB diganti sebelum production.');
}

/**
 * @param {string} target
 * @returns {string}
 */
const resolveFromRoot = (target) => path.isAbsolute(target) ? target : path.join(rootDir, target);

const databasePath = resolveFromRoot(toStr(process.env.DATABASE_PATH, './data/app.db'));
const uploadDir = resolveFromRoot(toStr(process.env.UPLOAD_DIR, './uploads'));
const proofDir = path.join(uploadDir, 'proof');
const mediaDir = path.join(uploadDir, 'media');

export const config = Object.freeze({
    env: nodeEnv,
    isProd,
    isDev: !isProd && !isTest,
    isTest,

    port: toInt(process.env.PORT, 8080),
    appUrl: toStr(process.env.APP_URL, 'http://localhost:8080').replace(/\/+$/, ''),
    appName: toStr(process.env.APP_NAME, 'HapWed'),
    rootDir,

    /**
     * Direktori yang boleh diakses publik.
     * Root repo TIDAK boleh di-serve: berisi .env, server/, data/app.db.
     */
    publicDirs: Object.freeze({
        assets: path.join(rootDir, 'assets'),
        css: path.join(rootDir, 'css'),
        js: path.join(rootDir, 'js'),
        dist: path.join(rootDir, 'dist'),
        proof: proofDir,
        media: mediaDir,
    }),

    databasePath,
    uploadDir,
    proofDir,
    mediaDir,

    jwt: Object.freeze({
        secret: jwtSecret.length >= 32 ? jwtSecret : 'dev-only-secret-jangan-dipakai-production-32',
        expiresIn: toStr(process.env.JWT_EXPIRES_IN, '7d'),
        issuer: 'undangan-web',
    }),

    upload: Object.freeze({
        dir: uploadDir,
        proofDir,
        mediaDir,
        maxBytes: toInt(process.env.MAX_UPLOAD_MB, 5) * 1024 * 1024,
        allowedMime: Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    }),

    /**
     * Batas unggahan media undangan (per jenis berkas).
     */
    media: Object.freeze({
        dir: mediaDir,
        imageMaxBytes: toInt(process.env.MAX_IMAGE_MB, 5) * 1024 * 1024,
        audioMaxBytes: toInt(process.env.MAX_AUDIO_MB, 15) * 1024 * 1024,
        videoMaxBytes: toInt(process.env.MAX_VIDEO_MB, 50) * 1024 * 1024,
        galleryMax: toInt(process.env.MAX_GALLERY_ITEMS, 30),
        imageMime: Object.freeze(['image/jpeg', 'image/png', 'image/webp']),
        audioMime: Object.freeze(['audio/mpeg', 'audio/mp4', 'audio/mp3', 'audio/x-mpeg']),
        videoMime: Object.freeze(['video/mp4']),
    }),

    smtp: Object.freeze({
        host: toStr(process.env.SMTP_HOST),
        port: toInt(process.env.SMTP_PORT, 587),
        secure: toBool(process.env.SMTP_SECURE, false),
        user: toStr(process.env.SMTP_USER),
        pass: toStr(process.env.SMTP_PASS, ''),
        from: toStr(process.env.MAIL_FROM, `${toStr(process.env.APP_NAME, 'HapWed')} <no-reply@localhost>`),
        get enabled() {
            return this.host.length > 0;
        },
    }),

    superAdmin: Object.freeze({
        email: toStr(process.env.SUPER_ADMIN_EMAIL, 'admin@localhost').toLowerCase(),
        password: toStr(process.env.SUPER_ADMIN_PASSWORD, 'Admin#12345'),
        name: toStr(process.env.SUPER_ADMIN_NAME, 'Super Admin'),
    }),

    limits: Object.freeze({
        jsonBody: '1mb',
        pageSizeDefault: 10,
        pageSizeMax: 50,
    }),

    token: Object.freeze({
        emailVerifyHours: 24,
        resetPasswordHours: 2,
        accessKeyBytes: 24,
    }),
});

/**
 * Pastikan direktori runtime tersedia.
 * @returns {void}
 */
export const ensureRuntimeDirs = () => {
    [path.dirname(config.databasePath), config.uploadDir, config.proofDir, config.mediaDir].forEach((dir) => {
        fs.mkdirSync(dir, { recursive: true });
    });
};
