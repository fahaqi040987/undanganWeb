import { config } from '../config.js';

/**
 * Definisi jenis media yang dapat diunggah penyewa.
 *
 * - `type`     : menentukan MIME yang diizinkan dan batas ukuran
 * - `dataPath` : lokasi penulisan URL di dalam kolom invitations.data
 * - `many`     : true = banyak berkas (galeri), false = satu berkas
 * - `label`    : dipakai pada pesan kesalahan
 */
export const MEDIA_KINDS = Object.freeze({
    cover: { type: 'image', dataPath: 'headline.cover', many: false, label: 'Foto utama (welcome)' },
    groom_photo: { type: 'image', dataPath: 'groom.photo', many: false, label: 'Foto mempelai pria' },
    bride_photo: { type: 'image', dataPath: 'bride.photo', many: false, label: 'Foto mempelai wanita' },
    qris: { type: 'image', dataPath: 'gift.qris', many: false, label: 'Gambar QRIS' },
    music: { type: 'audio', dataPath: 'music', many: false, label: 'Musik' },
    video: { type: 'video', dataPath: 'video', many: false, label: 'Video' },
    gallery: { type: 'image', dataPath: 'gallery', many: true, label: 'Galeri' },
});

export const MEDIA_KIND_LIST = Object.freeze(Object.keys(MEDIA_KINDS));

/**
 * @param {string} kind
 * @returns {object|null}
 */
export const ruleFor = (kind) => MEDIA_KINDS[String(kind)] ?? null;

/**
 * MIME yang diizinkan untuk sebuah jenis.
 * @param {string} kind
 * @returns {readonly string[]}
 */
export const allowedMimeFor = (kind) => {
    const rule = ruleFor(kind);

    if (!rule) {
        return [];
    }

    if (rule.type === 'audio') {
        return config.media.audioMime;
    }

    if (rule.type === 'video') {
        return config.media.videoMime;
    }

    return config.media.imageMime;
};

/**
 * Batas ukuran berkas untuk sebuah jenis.
 * @param {string} kind
 * @returns {number}
 */
export const maxBytesFor = (kind) => {
    const rule = ruleFor(kind);

    if (!rule) {
        return 0;
    }

    if (rule.type === 'audio') {
        return config.media.audioMaxBytes;
    }

    if (rule.type === 'video') {
        return config.media.videoMaxBytes;
    }

    return config.media.imageMaxBytes;
};
