import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config, ensureRuntimeDirs } from './config.js';
import { closeDb, hasSchema } from './db/client.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { globalLimiter } from './middleware/ratelimit.js';
import { apiRouter } from './routes/index.js';
import { renderDemoPage, renderInvitationPage, resolveDateTime } from './lib/invitation-page.js';
import { versionAssets } from './lib/asset-version.js';
import { startExpireJob } from './jobs/expire-subscriptions.js';
import * as invitationService from './services/invitation.service.js';
import * as themeService from './services/theme.service.js';
import * as mediaService from './services/media.service.js';

ensureRuntimeDirs();

// Gagal cepat dengan pesan jelas bila skema belum diterapkan.
if (!hasSchema()) {
    console.error(`\n[db] Skema belum ada di: ${config.databasePath}`);
    console.error('     Jalankan salah satu:');
    console.error('       npm run db:push      (development)');
    console.error('       npm run db:migrate   (production)');
    console.error('     lalu: npm run db:seed\n');
    process.exit(1);
}

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

/**
 * CSP dimatikan karena halaman memuat aset dari CDN
 * (Bootstrap, FontAwesome, Google Fonts) dan CSP bawaan helmet akan memblokirnya.
 */
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: config.limits.jsonBody }));
app.use(express.urlencoded({ extended: false, limit: config.limits.jsonBody }));

/* ------------------------------------------------------------------ *
 * Aset statis — ALLOWLIST eksplisit.
 * JANGAN memakai express.static('.') karena akan mengekspos
 * .env, server/, dan data/app.db.
 * ------------------------------------------------------------------ */
const staticOptions = { dotfiles: 'deny', index: false, redirect: false };

// Aset gambar/audio/video aman di-cache lama (isinya stabil).
app.use('/assets', express.static(config.publicDirs.assets, { ...staticOptions, maxAge: '7d' }));

// Kode (CSS/JS/bundle) TIDAK boleh di-cache lama: setelah deploy, browser
// wajib revalidasi (ETag → 304 bila belum berubah). Tanpa ini, HTML baru
// bisa dipasangkan dengan bundle JS lama dan UI rusak tanpa gejala jelas.
app.use('/css', express.static(config.publicDirs.css, { ...staticOptions, maxAge: 0, etag: true }));
app.use('/js', express.static(config.publicDirs.js, { ...staticOptions, maxAge: 0, etag: true }));
app.use('/dist', express.static(config.publicDirs.dist, { ...staticOptions, maxAge: 0, etag: true }));

/**
 * Bukti transfer TIDAK disajikan publik — hanya lewat route terautentikasi.
 * (diimplementasikan pada fase order)
 */

/* ------------------------------------------------------------------ *
 * API
 * ------------------------------------------------------------------ */
app.use('/api', globalLimiter, apiRouter);

/* ------------------------------------------------------------------ *
 * Berkas media undangan (publik)
 *
 * Nama berkas acak 24 karakter sehingga tidak dapat ditebak. Cache panjang
 * karena URL bersifat permanen (tidak pernah ditimpa).
 * ------------------------------------------------------------------ */
app.get('/media/:id', async (req, res) => {
    const row = await mediaService.findById(String(req.params.id));

    if (!row) {
        return res.status(404).type('text/plain').send('Media tidak ditemukan.');
    }

    const invitation = await invitationService.findById(row.invitationId);

    if (!invitation || invitation.status === 'suspended') {
        return res.status(404).type('text/plain').send('Media tidak tersedia.');
    }

    const absolute = mediaService.filePath(row.fileName);

    if (!fs.existsSync(absolute)) {
        return res.status(404).type('text/plain').send('Berkas media hilang.');
    }

    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(row.mimeType);

    return res.sendFile(absolute);
});

/* ------------------------------------------------------------------ *
 * Halaman
 * ------------------------------------------------------------------ */
/**
 * Kirim HTML dengan versi skrip ter-suntik dan tanpa cache.
 * HTML wajib revalidate agar tidak pernah dipasangkan dengan bundle JS lama.
 * @param {import('express').Response} res
 * @param {string} html
 * @returns {import('express').Response}
 */
const sendHtml = (res, html) => {
    res.set('Cache-Control', 'no-cache');
    return res.type('html').send(versionAssets(html));
};

/**
 * @param {string} file
 * @returns {import('express').RequestHandler}
 */
const page = (file) => (req, res) => {
    const target = path.join(config.rootDir, file);

    if (!fs.existsSync(target)) {
        return res.status(404).type('text/plain').send('Halaman belum tersedia.');
    }

    return sendHtml(res, fs.readFileSync(target, 'utf8'));
};

/**
 * Daftar halaman statis. Keduanya didukung:
 * - nama berkas asli (/dashboard.html) → dipakai tautan email & aset relatif
 * - alias bersih (/dashboard)
 */
const PAGES = Object.freeze([
    { route: '/dashboard', file: 'dashboard.html' },
    { route: '/dashboard.html', file: 'dashboard.html' },
    { route: '/console', file: 'console.html' },
    { route: '/console.html', file: 'console.html' },
]);

PAGES.forEach(({ route, file }) => app.get(route, page(file)));

/* ------------------------------------------------------------------ *
 * Undangan tamu
 * ------------------------------------------------------------------ */

/**
 * Halaman demo (template apa adanya, tanpa data penyewa).
 */
app.get(['/', '/index.html'], (req, res) => {
    sendHtml(res, renderDemoPage());
});

/**
 * Halaman undangan milik penyewa.
 * ?theme=<slug> menampilkan pratinjau tema (boleh untuk undangan draft).
 */
app.get('/u/:slug', async (req, res) => {
    const invitation = await invitationService.findBySlug(String(req.params.slug));

    if (!invitation) {
        return res.status(404).type('html').send(`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Undangan tidak ditemukan</title>
<link rel="stylesheet" href="/css/common.css">
</head><body class="d-flex align-items-center justify-content-center vh-100 text-center">
<div><h1 style="font-size:1.5rem;">Undangan tidak ditemukan</h1>
<p class="text-secondary mb-0">Periksa kembali tautan yang Anda terima.</p></div>
</body></html>`);
    }

    const requestedThemeSlug = String(req.query.theme ?? '').trim();
    const preview = requestedThemeSlug.length > 0 || req.query.preview === '1';

    if (invitation.status === 'suspended') {
        return res.status(403).type('html').send('<h1>Undangan tidak tersedia</h1>');
    }

    let theme = null;

    if (requestedThemeSlug) {
        theme = await themeService.findBySlug(requestedThemeSlug);
    } else if (invitation.themeId) {
        theme = await themeService.findById(invitation.themeId);
    }

    const data = invitation.data ?? {};
    const couple = data.headline?.coupleLabel ?? config.appName;
    const coverPath = data.headline?.cover || data.groom?.photo || '/assets/images/bg.webp';
    const pageUrl = `${config.appUrl}/u/${invitation.slug}`;

    return sendHtml(res, renderInvitationPage({
        slug: invitation.slug,
        themeSlug: theme?.slug ?? invitationService.DEFAULT_THEME_SLUG,
        themeCssFile: theme?.cssFile ?? `/css/themes/${invitationService.DEFAULT_THEME_SLUG}.css`,
        accessKey: invitation.accessKey,
        audioUrl: data.music ?? '/assets/music/pure-love-304010.mp3',
        dateTime: resolveDateTime(data),
        confetti: Boolean(invitation.isConfettiAnimation),
        preview,
        title: `Undangan Pernikahan ${couple}`,
        description: data.headline?.invitationText ?? `Undangan pernikahan ${couple}. Kami mengundang Anda untuk berkenan hadir.`,
        image: coverPath.startsWith('http') ? coverPath : `${config.appUrl}${coverPath}`,
        url: pageUrl,
    }));
});

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(config.port, () => {
    console.log(`[${config.appName}] server berjalan di ${config.appUrl} (env: ${config.env})`);
});

const stopExpireJob = startExpireJob();

/**
 * @param {string} signal
 * @returns {void}
 */
const shutdown = (signal) => {
    console.log(`\n[${signal}] menutup server...`);
    stopExpireJob();
    server.close(() => {
        closeDb();
        process.exit(0);
    });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

export { app };
