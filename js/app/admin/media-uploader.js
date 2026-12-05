import { util } from '../../common/util.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST, HTTP_PUT, HTTP_DELETE } from '../../connection/request.js';

/**
 * Komponen unggah media undangan.
 *
 * Semua berkas dikirim ke /api/media/:kind dan URL hasilnya ditulis server
 * ke kolom data undangan (mis. data.headline.cover = '/media/mdm_xxx'),
 * sehingga renderer undangan tidak perlu diubah.
 *
 * Sumber data untuk pratinjau & kuota adalah GET /api/media (tabel media),
 * bukan menebak id dari URL di data undangan.
 */
export const mediaUploader = (() => {

    /**
     * Atribut `accept` per jenis agar pemilih berkas hanya menampilkan
     * format yang didukung. Batas ukuran tetap divalidasi di server.
     */
    const ACCEPT = Object.freeze({
        image: 'image/jpeg,image/png,image/webp',
        audio: 'audio/mpeg,audio/mp4',
        video: 'video/mp4',
    });

    const KIND_META = Object.freeze({
        cover: { type: 'image', label: 'Foto utama (welcome)' },
        groom_photo: { type: 'image', label: 'Foto mempelai pria' },
        bride_photo: { type: 'image', label: 'Foto mempelai wanita' },
        qris: { type: 'image', label: 'Gambar QRIS' },
        music: { type: 'audio', label: 'Musik' },
        video: { type: 'video', label: 'Video' },
    });

    /**
     * @type {{ items: object[], usage: object|null }}
     */
    let state = { items: [], usage: null };

    /**
     * @param {string} id
     * @returns {HTMLElement|null}
     */
    const el = (id) => document.getElementById(id);

    /**
     * @param {number} bytes
     * @returns {string}
     */
    const formatBytes = (bytes) => {
        const value = Number(bytes ?? 0);

        if (value < 1024) {
            return `${value} B`;
        }

        if (value < 1024 * 1024) {
            return `${(value / 1024).toFixed(0)} KB`;
        }

        return `${(value / (1024 * 1024)).toFixed(1)} MB`;
    };

    /**
     * @param {string} kind
     * @returns {object[]}
     */
    const itemsOf = (kind) => state.items.filter((item) => item.kind === kind);

    /**
     * Media terbaru untuk jenis berkas tunggal.
     * @param {string} kind
     * @returns {object|null}
     */
    const latestOf = (kind) => {
        const rows = itemsOf(kind);
        return rows.length > 0 ? rows[rows.length - 1] : null;
    };

    /**
     * Tampilkan indikator kuota galeri.
     * @returns {void}
     */
    const renderUsage = () => {
        const target = el('media-gallery-usage');

        if (target && state.usage) {
            target.textContent = `${state.usage.gallery_count}/${state.usage.gallery_max} foto`;
        }
    };

    /**
     * Pratinjau satu jenis media (foto / qris / musik / video).
     * @param {string} kind
     * @returns {void}
     */
    const renderSingle = (kind) => {
        const meta = KIND_META[kind];
        const box = el(`media-preview-${kind}`);
        const removeBtn = el(`media-remove-${kind}`);

        if (!meta || !box) {
            return;
        }

        const item = latestOf(kind);
        const value = item?.url ?? '';

        if (meta.type === 'audio') {
            util.safeInnerHTML(box, item
                ? `<audio controls preload="none" class="w-100" src="${util.escapeHtml(value)}"></audio>`
                : '<p class="text-secondary mb-0" style="font-size: 0.8rem;">Belum ada musik.</p>');
        } else if (meta.type === 'video') {
            util.safeInnerHTML(box, item
                ? `<video controls preload="metadata" class="w-100 rounded-3" style="max-height: 12rem;" src="${util.escapeHtml(value)}"></video>`
                : '<p class="text-secondary mb-0" style="font-size: 0.8rem;">Belum ada video.</p>');
        } else {
            util.safeInnerHTML(box, item
                ? `<img src="${util.escapeHtml(value)}" alt="${util.escapeHtml(meta.label)}" class="media-thumb" title="${util.escapeHtml(item.original_name ?? '')} · ${formatBytes(item.size_bytes)}">`
                : '<div class="media-thumb media-thumb-empty"><i class="fa-regular fa-image"></i></div>');
        }

        if (removeBtn) {
            removeBtn.classList.toggle('d-none', !item);
        }
    };

    /**
     * Grid galeri + tombol hapus & geser urutan.
     * @returns {void}
     */
    const renderGallery = () => {
        const grid = el('media-gallery-grid');

        if (!grid) {
            return;
        }

        const items = itemsOf('gallery');

        if (items.length === 0) {
            util.safeInnerHTML(grid, '<div class="col-12"><p class="text-secondary mb-0" style="font-size: 0.8rem;">Belum ada foto galeri.</p></div>');
            return;
        }

        util.safeInnerHTML(grid, items.map((item, index) => `<div class="col-4 col-lg-3">
                <div class="position-relative media-gallery-item">
                    <img src="${util.escapeHtml(item.url)}" alt="Galeri ${index + 1}" class="media-thumb media-thumb-square" title="${util.escapeHtml(item.original_name ?? '')} · ${formatBytes(item.size_bytes)}">
                    <div class="media-gallery-actions">
                        ${index > 0 ? `<button type="button" class="btn btn-sm btn-dark rounded-circle p-0 media-mini-btn" title="Geser ke kiri" onclick="undangan.admin.mediaUploader.moveGallery('${util.escapeHtml(item.id)}', -1)"><i class="fa-solid fa-chevron-left"></i></button>` : ''}
                        ${index < items.length - 1 ? `<button type="button" class="btn btn-sm btn-dark rounded-circle p-0 media-mini-btn" title="Geser ke kanan" onclick="undangan.admin.mediaUploader.moveGallery('${util.escapeHtml(item.id)}', 1)"><i class="fa-solid fa-chevron-right"></i></button>` : ''}
                        <button type="button" class="btn btn-sm btn-danger rounded-circle p-0 media-mini-btn" title="Hapus" onclick="undangan.admin.mediaUploader.removeGallery('${util.escapeHtml(item.id)}')"><i class="fa-solid fa-trash-can"></i></button>
                    </div>
                </div>
            </div>`).join(''));

        renderUsage();
    };

    /**
     * @returns {void}
     */
    const render = () => {
        Object.keys(KIND_META).forEach(renderSingle);
        renderGallery();
        renderUsage();
    };

    /**
     * Ambil daftar media terbaru dari server lalu render.
     * @returns {Promise<void>}
     */
    const refresh = async () => {
        const res = await request(HTTP_GET, '/api/media')
            .token(session.getToken())
            .send();

        state = {
            items: Array.isArray(res.data?.items) ? res.data.items : [],
            usage: res.data?.usage ?? null,
        };

        render();
    };

    /**
     * Buka pemilih berkas untuk sebuah jenis.
     * @param {string} kind
     * @returns {void}
     */
    const pick = (kind) => {
        const meta = KIND_META[kind] ?? (kind === 'gallery' ? { type: 'image' } : null);
        const input = el(`media-input-${kind}`);

        if (!meta || !input) {
            return;
        }

        input.setAttribute('accept', ACCEPT[meta.type] ?? ACCEPT.image);
        input.value = '';
        input.click();
    };

    /**
     * Unggah berkas yang dipilih. Setiap berkas dirender ulang segera
     * agar keberhasilan/gagal sebagian langsung terlihat.
     * @param {string} kind
     * @param {HTMLInputElement} input
     * @returns {Promise<void>}
     */
    const upload = async (kind, input) => {
        const files = Array.from(input.files ?? []);

        if (files.length === 0) {
            return;
        }

        const targets = kind === 'gallery' ? files : [files[0]];
        const status = el(`media-status-${kind}`);
        const failed = [];
        let done = 0;

        for (const [index, file] of targets.entries()) {
            if (status) {
                status.textContent = targets.length > 1
                    ? `Mengunggah ${index + 1}/${targets.length}…`
                    : 'Mengunggah…';
            }

            const formData = new FormData();
            formData.append('file', file);

            try {
                await request(HTTP_POST, `/api/media/${kind}`)
                    .token(session.getToken())
                    .bodyForm(formData)
                    .withTimeout(180000)
                    .send();

                done += 1;
            } catch {
                // pesan dari request.js sudah ditampilkan; catat nama berkasnya
                failed.push(file.name);
            }

            await refresh();
        }

        if (status) {
            status.textContent = '';
        }

        input.value = '';

        if (failed.length === 0) {
            util.notify(done > 1 ? `${done} berkas terunggah` : 'Berkas terunggah').success();
            return;
        }

        util.notify(`${done} berhasil, ${failed.length} gagal: ${failed.join(', ')}`).warning();
    };

    /**
     * @param {string} kind
     * @param {HTMLInputElement} input
     * @returns {void}
     */
    const changed = (kind, input) => {
        upload(kind, input).catch(() => {
            // ditangani di dalam upload()
        });
    };

    /**
     * @param {string} id
     * @returns {Promise<void>}
     */
    const removeById = async (id) => {
        try {
            await request(HTTP_DELETE, `/api/media/${encodeURIComponent(id)}`)
                .token(session.getToken())
                .send();

            await refresh();
        } catch {
            // ditangani request.js
        }
    };

    /**
     * Hapus media berkas tunggal (foto utama, foto mempelai, QRIS, musik, video).
     * @param {string} kind
     * @returns {Promise<void>}
     */
    const removeSingle = async (kind) => {
        const meta = KIND_META[kind];
        const item = latestOf(kind);

        if (!meta || !item || !util.ask(`Hapus ${meta.label.toLowerCase()}?`)) {
            return;
        }

        await removeById(item.id);
        util.notify(`${meta.label} dihapus`).success();
    };

    /**
     * Hapus satu foto galeri.
     * @param {string} id
     * @returns {Promise<void>}
     */
    const removeGallery = async (id) => {
        if (!id || !util.ask('Hapus foto ini dari galeri?')) {
            return;
        }

        await removeById(id);
        util.notify('Foto galeri dihapus').success();
    };

    /**
     * Geser urutan foto galeri.
     * @param {string} id
     * @param {number} direction -1 ke kiri, 1 ke kanan
     * @returns {Promise<void>}
     */
    const moveGallery = async (id, direction) => {
        const ids = itemsOf('gallery').map((item) => item.id);
        const from = ids.indexOf(id);
        const to = from + direction;

        if (from === -1 || to < 0 || to >= ids.length) {
            return;
        }

        const reordered = ids.slice();
        reordered.splice(to, 0, reordered.splice(from, 1)[0]);

        try {
            await request(HTTP_PUT, '/api/media/order')
                .token(session.getToken())
                .body({ ids: reordered })
                .send();

            await refresh();
        } catch {
            // ditangani request.js
        }
    };

    /**
     * @returns {Promise<void>}
     */
    const init = async () => {
        await refresh();
    };

    return {
        init,
        refresh,
        pick,
        changed,
        removeSingle,
        removeGallery,
        moveGallery,
    };
})();
