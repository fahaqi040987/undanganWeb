import { util } from '../../common/util.js';
import { storage } from '../../common/storage.js';

/**
 * Modul "Bagikan": tautan undangan + generator tautan bertanda nama tamu.
 *
 * Nama tamu dikirim sebagai query `?to=` dan dibaca oleh halaman undangan
 * (js/app/guest/guest.js → showGuestName) untuk menampilkan
 * "Kepada Yth … <nama>".
 */
export const share = (() => {

    /**
     * @type {{ base: string, entries: { name: string, url: string }[] }}
     */
    const state = { base: '', entries: [] };

    /**
     * @param {string} id
     * @returns {HTMLElement|null}
     */
    const el = (id) => document.getElementById(id);

    /**
     * Tautan undangan tanpa nama tamu.
     * @returns {string}
     */
    const baseUrl = () => {
        const slug = storage('user').get('slug');

        if (!slug) {
            return '';
        }

        return `${window.location.origin}/u/${encodeURIComponent(slug)}`;
    };

    /**
     * @param {string} name
     * @returns {string}
     */
    const guestUrl = (name) => `${state.base}?to=${encodeURIComponent(name)}`;

    /**
     * @param {string} name
     * @returns {string}
     */
    const waUrl = (name) => `https://wa.me/?text=${encodeURIComponent(`Halo ${name}, ini undangan kami: ${guestUrl(name)}`)}`;

    /**
     * @returns {void}
     */
    const renderMain = () => {
        const input = el('share-main-url');
        const copy = el('share-main-copy');
        const open = el('share-main-open');
        const status = el('share-status');

        if (input) {
            input.value = state.base;
        }

        if (copy && state.base) {
            copy.setAttribute('data-copy', state.base);
        }

        if (open && state.base) {
            open.setAttribute('href', state.base);
        }

        if (status) {
            const value = storage('user').get('status') ?? '-';
            status.textContent = value;
            status.className = `badge subscription-badge ${value === 'published' ? 'text-bg-success' : 'text-bg-secondary'}`;
        }
    };

    /**
     * Render tautan untuk satu tamu.
     * @returns {void}
     */
    const single = () => {
        const name = (el('share-guest-name')?.value ?? '').trim();
        const input = el('share-guest-url');
        const copy = el('share-guest-copy');
        const wa = el('share-guest-wa');

        if (!input || !copy || !wa) {
            return;
        }

        if (name.length === 0) {
            input.value = '';
            copy.setAttribute('data-copy', '');
            wa.classList.add('disabled');
            wa.setAttribute('href', '#');
            return;
        }

        const url = guestUrl(name);
        input.value = url;
        copy.setAttribute('data-copy', url);
        wa.classList.remove('disabled');
        wa.setAttribute('href', waUrl(name));
    };

    /**
     * Buat tautan untuk banyak nama sekaligus.
     * @returns {void}
     */
    const bulk = () => {
        const raw = el('share-bulk-names')?.value ?? '';
        const list = el('share-bulk-list');

        const names = raw
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line.length > 0)
            .slice(0, 300);

        state.entries = names.map((name) => ({ name, url: guestUrl(name) }));

        if (!list) {
            return;
        }

        if (state.entries.length === 0) {
            util.safeInnerHTML(list, '<p class="text-secondary mb-0" style="font-size: 0.8rem;">Belum ada nama.</p>');
            return;
        }

        util.safeInnerHTML(list, state.entries.map((entry) => `<div class="d-flex align-items-center gap-1 mb-1">
                <span class="text-truncate flex-shrink-0" style="font-size: 0.78rem; max-width: 7rem;" title="${util.escapeHtml(entry.name)}">${util.escapeHtml(entry.name)}</span>
                <input type="text" class="form-control form-control-sm rounded-3 shadow-sm" style="font-size: 0.7rem;" value="${util.escapeHtml(entry.url)}" readonly>
                <button type="button" class="btn btn-sm btn-outline-secondary rounded-3 py-0 px-2" data-copy="${util.escapeHtml(entry.url)}" onclick="undangan.util.copy(this)" aria-label="Salin"><i class="fa-solid fa-copy"></i></button>
                <a class="btn btn-sm btn-outline-success rounded-3 py-0 px-2" href="${util.escapeHtml(waUrl(entry.name))}" target="_blank" rel="noopener" aria-label="WhatsApp"><i class="fa-brands fa-whatsapp"></i></a>
            </div>`).join(''));

        util.notify(`${state.entries.length} tautan dibuat`).success();
    };

    /**
     * Unduh daftar tautan sebagai CSV.
     * @returns {void}
     */
    const downloadCsv = () => {
        if (state.entries.length === 0) {
            util.notify('Buat tautan terlebih dahulu').warning();
            return;
        }

        /**
         * @param {unknown} value
         * @returns {string}
         */
        const cell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const lines = [
            ['nama', 'tautan'].map(cell).join(','),
            ...state.entries.map((entry) => [entry.name, entry.url].map(cell).join(',')),
        ];

        const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
        const href = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = href;
        link.download = `tautan-tamu-${storage('user').get('slug') ?? 'undangan'}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(href);
    };

    /**
     * @returns {void}
     */
    const init = () => {
        state.base = baseUrl();
        state.entries = [];
        renderMain();
        single();
    };

    return {
        init,
        single,
        bulk,
        downloadCsv,
    };
})();
