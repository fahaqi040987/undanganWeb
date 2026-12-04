import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const TEMPLATE_PATH = path.join(config.rootDir, 'index.html');

/**
 * Escape untuk disisipkan ke atribut HTML.
 * @param {unknown} value
 * @returns {string}
 */
const attr = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

/**
 * Escape untuk disisipkan ke dalam <script> JSON.
 * @param {unknown} value
 * @returns {string}
 */
const json = (value) => JSON.stringify(value ?? null).replace(/</g, '\\u003c');

/**
 * Ambil waktu akad untuk countdown, format "YYYY-MM-DD HH:mm:ss".
 * @param {any} data
 * @param {string} fallback
 * @returns {string}
 */
const eventDateTime = (data, fallback) => {
    const akad = data?.events?.akad;
    const date = akad?.date;
    const time = akad?.timeStart ?? '09:00';

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
        return fallback;
    }

    const normalized = String(time).length === 5 ? `${time}:00` : String(time);
    return `${date} ${normalized}`;
};

/**
 * Ganti atribut content pada tag meta yang cocok.
 * @param {string} html
 * @param {RegExp} pattern
 * @param {string} value
 * @returns {string}
 */
const replaceMetaContent = (html, pattern, value) => html.replace(pattern, (tag) => tag.replace(/content="[^"]*"/, `content="${attr(value)}"`));

/**
 * Render index.html sebagai halaman undangan tamu.
 *
 * Template dibaca dari disk lalu atribut kunci disuntik:
 * - <html data-theme>          → tema penyewa
 * - <link id="theme-skin">     → berkas CSS tema
 * - <title> & meta OG          → judul pasangan (penting untuk pratinjau WhatsApp)
 * - <body data-*>              → slug, access key, api url, audio, waktu akad
 * - window.__INVITATION_SLUG__ → dipakai renderer untuk mengambil data
 *
 * @param {{ slug: string, themeSlug: string, themeCssFile: string, accessKey: string,
 *           audioUrl: string, dateTime: string, confetti: boolean, preview: boolean,
 *           title: string, description: string, image: string, url: string }} opt
 * @returns {string}
 */
export const renderInvitationPage = (opt) => {
    let html = fs.readFileSync(TEMPLATE_PATH, 'utf8');

    html = html.replace(
        /<html[^>]*>/,
        `<html lang="id" data-bs-theme="auto" data-theme="${attr(opt.themeSlug)}">`,
    );

    html = html.replace(
        /<link[^>]*id="theme-skin"[^>]*>/,
        `<link rel="stylesheet" id="theme-skin" href="${attr(opt.themeCssFile)}">`,
    );

    // Judul & meta sosial milik penyewa (bukan milik template demo).
    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${attr(opt.title)}</title>`);
    html = replaceMetaContent(html, /<meta\s+name="title"[^>]*>/i, opt.title);
    html = replaceMetaContent(html, /<meta\s+name="description"[^>]*>/i, opt.description);
    html = replaceMetaContent(html, /<meta\s+property="og:title"[^>]*>/i, opt.title);
    html = replaceMetaContent(html, /<meta\s+property="og:description"[^>]*>/i, opt.description);
    html = replaceMetaContent(html, /<meta\s+property="og:site_name"[^>]*>/i, opt.title);
    html = replaceMetaContent(html, /<meta\s+property="og:image:secure_url"[^>]*>/i, opt.image);
    html = replaceMetaContent(html, /<meta\s+property="og:image"[^>]*>/i, opt.image);
    html = replaceMetaContent(html, /<meta\s+property="og:url"[^>]*>/i, opt.url);
    html = html.replace(/<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${attr(opt.url)}">`);

    const bodyAttrs = [
        'id="invitation-root"',
        `data-slug="${attr(opt.slug)}"`,
        `data-key="${attr(opt.accessKey)}"`,
        `data-url="${attr(`${config.appUrl}/`)}"`,
        `data-audio="${attr(opt.audioUrl)}"`,
        `data-time="${attr(opt.dateTime)}"`,
        `data-confetti="${opt.confetti ? 'true' : 'false'}"`,
        `data-preview="${opt.preview ? 'true' : 'false'}"`,
    ].join(' ');

    html = html.replace(/<body[^>]*>/, `<body ${bodyAttrs}>`);

    const bootstrapScript = [
        '<script>',
        `window.__INVITATION_SLUG__=${json(opt.slug)};`,
        `window.__INVITATION_PREVIEW__=${opt.preview ? 'true' : 'false'};`,
        '</script>',
        '</head>',
    ].join('');

    html = html.replace('</head>', bootstrapScript);

    return html;
};

/**
 * Render halaman demo (template apa adanya, tanpa data penyewa).
 * Bagian komentar dihapus otomatis oleh guest.js karena data-key kosong.
 * @returns {string}
 */
export const renderDemoPage = () => {
    const html = fs.readFileSync(TEMPLATE_PATH, 'utf8');

    const bodyAttrs = [
        'id="invitation-root"',
        'data-slug=""',
        'data-key=""',
        `data-url="${attr(`${config.appUrl}/`)}"`,
        'data-audio="/assets/music/pure-love-304010.mp3"',
        'data-time="2024-01-01 09:30:00"',
        'data-confetti="true"',
    ].join(' ');

    return html.replace(/<body[^>]*>/, `<body ${bodyAttrs}>`);
};

/**
 * @param {any} data
 * @returns {string}
 */
export const resolveDateTime = (data) => eventDateTime(data, '2024-01-01 09:30:00');
