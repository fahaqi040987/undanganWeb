import { util } from '../../common/util.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_PUT } from '../../connection/request.js';

export const invitationForm = (() => {

    /**
     * @type {object|null}
     */
    let inv = null;

    /**
     * Pemetaan id input -> path pada objek data undangan.
     */
    const SIMPLE_FIELDS = Object.freeze([
        ['inv-headline-title', 'headline.title'],
        ['inv-headline-couple', 'headline.coupleLabel'],
        ['inv-headline-date', 'headline.dateLabel'],
        ['inv-headline-greeting', 'headline.greeting'],
        ['inv-headline-text', 'headline.invitationText'],
        ['inv-headline-closing', 'headline.closing'],

        ['inv-groom-name', 'groom.name'],
        ['inv-groom-order', 'groom.order'],
        ['inv-groom-father', 'groom.father'],
        ['inv-groom-mother', 'groom.mother'],

        ['inv-bride-name', 'bride.name'],
        ['inv-bride-order', 'bride.order'],
        ['inv-bride-father', 'bride.father'],
        ['inv-bride-mother', 'bride.mother'],

        ['inv-akad-date', 'events.akad.date'],
        ['inv-akad-start', 'events.akad.timeStart'],
        ['inv-akad-end', 'events.akad.timeEnd'],
        ['inv-resepsi-date', 'events.resepsi.date'],
        ['inv-resepsi-start', 'events.resepsi.timeStart'],
        ['inv-resepsi-end', 'events.resepsi.timeEnd'],

        ['inv-location-address', 'events.akad.address'],
        ['inv-location-maps', 'events.akad.mapsUrl'],

        ['inv-dresscode-note', 'dresscode.note'],

        ['inv-gift-bank-name', 'gift.bank.name'],
        ['inv-gift-bank-number', 'gift.bank.number'],
        ['inv-gift-bank-holder', 'gift.bank.holder'],
        ['inv-gift-phone', 'gift.phone'],
        ['inv-gift-address', 'gift.address'],

    ]);

    /**
     * @param {string} id
     * @returns {HTMLElement|null}
     */
    const el = (id) => document.getElementById(id);

    /**
     * @param {object} obj
     * @param {string} path
     * @returns {any}
     */
    const getPath = (obj, path) => path.split('.').reduce((acc, key) => (acc === null || acc === undefined ? undefined : acc[key]), obj);

    /**
     * Set nilai nested secara immutable-friendly (mutasi lokal).
     * @param {object} obj
     * @param {string} path
     * @param {any} value
     * @returns {void}
     */
    const setPath = (obj, path, value) => {
        const keys = path.split('.');
        const last = keys.pop();
        const target = keys.reduce((acc, key) => {
            if (typeof acc[key] !== 'object' || acc[key] === null) {
                acc[key] = {};
            }
            return acc[key];
        }, obj);

        target[last] = value;
    };

    /* ------------------------------------------------------------------ *
     * Baris dinamis (kisah cinta & kutipan)
     * ------------------------------------------------------------------ */

    /**
     * Palet warna dress code siap pakai.
     */
    const DRESS_PRESETS = Object.freeze({
        earth: ['#8b5e34', '#c8a97e', '#e9d8a6', '#5a4632'],
        pastel: ['#fde8ef', '#e0f2f1', '#fff9c4', '#e1d5f5'],
        mono: ['#ffffff', '#d9d9d9', '#8c8c8c', '#1a1a1a'],
        gold: ['#c9a227', '#e6d5a8', '#8c6d1f'],
        sage: ['#e8efe2', '#b7c9a8', '#7c8f6f'],
    });

    const MAX_DRESS_COLORS = 8;

    /**
     * Satu baris pemilih warna.
     * @param {string} hex
     * @returns {string}
     */
    const dressRow = (hex) => {
        const value = /^#[0-9a-fA-F]{6}$/.test(String(hex)) ? String(hex) : '#ffffff';

        return `<div class="d-flex align-items-center gap-1 mb-1" data-dress-row>
            <input type="color" class="form-control form-control-color form-control-sm rounded-3 shadow-sm p-1" value="${util.escapeHtml(value)}" oninput="undangan.admin.invitationForm.syncDressLabel(this)" aria-label="Warna dress code">
            <span class="text-secondary" data-dress-label style="font-size: 0.72rem; font-family: monospace;">${util.escapeHtml(value)}</span>
            <button type="button" class="btn btn-sm btn-outline-danger rounded-3 py-0 px-2 ms-auto" onclick="undangan.admin.invitationForm.removeDressColor(this)" aria-label="Hapus warna"><i class="fa-solid fa-trash-can"></i></button>
        </div>`;
    };

    /**
     * @param {HTMLInputElement} input
     * @returns {void}
     */
    const syncDressLabel = (input) => {
        const label = input.parentElement?.querySelector('[data-dress-label]');

        if (label) {
            label.textContent = input.value;
        }
    };

    /**
     * @returns {string[]}
     */
    const readDressColors = () => Array.from(el('dresscode-color-list')?.querySelectorAll('[data-dress-row]') ?? [])
        .map((row) => row.querySelector('input[type="color"]')?.value ?? '')
        .filter((value) => value.length > 0);

    /**
     * @param {string[]} colors
     * @returns {void}
     */
    const renderDressColors = (colors) => {
        const list = el('dresscode-color-list');

        if (!list) {
            return;
        }

        const safe = Array.isArray(colors) ? colors.slice(0, MAX_DRESS_COLORS) : [];
        util.safeInnerHTML(list, safe.map(dressRow).join(''));
    };

    /**
     * @param {string} [hex='#ffffff']
     * @returns {void}
     */
    const addDressColor = (hex = '#ffffff') => {
        const list = el('dresscode-color-list');

        if (!list) {
            return;
        }

        if (list.querySelectorAll('[data-dress-row]').length >= MAX_DRESS_COLORS) {
            util.notify(`Maksimal ${MAX_DRESS_COLORS} warna`).warning();
            return;
        }

        list.insertAdjacentHTML('beforeend', dressRow(hex));
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const removeDressColor = (button) => {
        button.closest('[data-dress-row]')?.remove();
    };

    /**
     * @param {string} name
     * @returns {void}
     */
    const applyDressPreset = (name) => {
        const preset = DRESS_PRESETS[name];

        if (preset) {
            renderDressColors(preset);
        }
    };

    /**
     * @param {string} containerId
     * @param {object[]} items
     * @param {function(object, number): string} template
     * @returns {void}
     */
    const renderRows = (containerId, items, template) => {
        const container = el(containerId);

        if (!container) {
            return;
        }

        util.safeInnerHTML(container, items.map((item, i) => template(item, i)).join(''));
    };

    /**
     * @param {object} item
     * @param {number} index
     * @returns {string}
     */
    const storyRow = (item, index) => `
        <div class="border rounded-4 p-2 mb-2" data-story-row>
            <div class="d-flex justify-content-between align-items-center mb-1">
                <small class="text-secondary">Kisah ${index + 1}</small>
                <button type="button" class="btn btn-sm btn-outline-danger rounded-4 py-0 px-2" onclick="undangan.admin.invitationForm.removeRow(this)"><i class="fa-solid fa-trash-can"></i></button>
            </div>
            <input type="text" class="form-control form-control-sm rounded-4 shadow-sm mb-2" data-story-title value="${util.escapeHtml(item.title ?? '')}" placeholder="Judul kisah" maxlength="80">
            <textarea class="form-control form-control-sm rounded-4 shadow-sm" data-story-text rows="2" maxlength="1000" placeholder="Cerita">${util.escapeHtml(item.text ?? '')}</textarea>
        </div>`;

    /**
     * @param {object} item
     * @param {number} index
     * @returns {string}
     */
    const quoteRow = (item, index) => `
        <div class="border rounded-4 p-2 mb-2" data-quote-row>
            <div class="d-flex justify-content-between align-items-center mb-1">
                <small class="text-secondary">Kutipan ${index + 1}</small>
                <button type="button" class="btn btn-sm btn-outline-danger rounded-4 py-0 px-2" onclick="undangan.admin.invitationForm.removeRow(this)"><i class="fa-solid fa-trash-can"></i></button>
            </div>
            <textarea class="form-control form-control-sm rounded-4 shadow-sm mb-2" data-quote-text rows="2" maxlength="500" placeholder="Teks kutipan">${util.escapeHtml(item.text ?? '')}</textarea>
            <input type="text" class="form-control form-control-sm rounded-4 shadow-sm" data-quote-source value="${util.escapeHtml(item.source ?? '')}" placeholder="Sumber (QS. ...)" maxlength="120">
        </div>`;

    /**
     * @returns {void}
     */
    const renderLists = () => {
        const story = Array.isArray(inv?.data?.story) ? inv.data.story : [];
        const quotes = Array.isArray(inv?.data?.quotes) ? inv.data.quotes : [];

        renderRows('inv-story-list', story, storyRow);
        renderRows('inv-quotes-list', quotes, quoteRow);
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const addStory = (button) => {
        void button;
        const container = el('inv-story-list');
        const count = container ? container.querySelectorAll('[data-story-row]').length : 0;

        container?.insertAdjacentHTML('beforeend', storyRow({}, count));
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const addQuote = (button) => {
        void button;
        const container = el('inv-quotes-list');
        const count = container ? container.querySelectorAll('[data-quote-row]').length : 0;

        container?.insertAdjacentHTML('beforeend', quoteRow({}, count));
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const removeRow = (button) => {
        button.closest('[data-story-row], [data-quote-row]')?.remove();
    };

    /* ------------------------------------------------------------------ *
     * Isi & kumpulkan form
     * ------------------------------------------------------------------ */

    /**
     * @returns {void}
     */
    const fill = () => {
        SIMPLE_FIELDS.forEach(([id, path]) => {
            const input = el(id);

            if (!input) {
                return;
            }

            const value = getPath(inv?.data, path);

            input.value = value ?? '';
        });

        renderLists();
        renderDressColors(getPath(inv?.data, 'dresscode.colors'));
    };

    /**
     * @returns {object}
     */
    const collect = () => {
        const data = {};

        SIMPLE_FIELDS.forEach(([id, path]) => {
            const input = el(id);

            if (!input) {
                return;
            }

            setPath(data, path, input.value.trim());
        });

        // Alamat & maps dipakai kedua acara
        const address = el('inv-location-address')?.value.trim() ?? '';
        const maps = el('inv-location-maps')?.value.trim() ?? '';
        setPath(data, 'events.resepsi.address', address);
        setPath(data, 'events.resepsi.mapsUrl', maps);
        setPath(data, 'events.akad.mapsUrl', maps);

        const story = Array.from(el('inv-story-list')?.querySelectorAll('[data-story-row]') ?? [])
            .map((row) => ({
                title: row.querySelector('[data-story-title]')?.value.trim() ?? '',
                text: row.querySelector('[data-story-text]')?.value.trim() ?? '',
            }))
            .filter((s) => s.title.length > 0 || s.text.length > 0);

        const quotes = Array.from(el('inv-quotes-list')?.querySelectorAll('[data-quote-row]') ?? [])
            .map((row) => ({
                text: row.querySelector('[data-quote-text]')?.value.trim() ?? '',
                source: row.querySelector('[data-quote-source]')?.value.trim() ?? '',
            }))
            .filter((q) => q.text.length > 0);

        setPath(data, 'dresscode.colors', readDressColors());
        setPath(data, 'story', story);
        setPath(data, 'quotes', quotes);

        return data;
    };

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const res = await request(HTTP_GET, '/api/invitation')
            .token(session.getToken())
            .send();

        inv = res.data;
        fill();
    };

    /**
     * Pola tautan Google Maps yang diterima.
     * Contoh: maps.app.goo.gl/…, goo.gl/maps/…, google.com/maps/…, maps.google.com/…
     */
    const MAPS_PATTERN = /^https?:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+\/)/i;

    /**
     * Buka Google Maps berdasarkan alamat yang sudah diisi.
     * @returns {void}
     */
    const openMaps = () => {
        const address = el('inv-location-address')?.value.trim() ?? '';
        const couple = el('inv-headline-couple')?.value.trim() ?? '';
        const query = address.length > 0 ? address : couple;

        if (query.length === 0) {
            util.notify('Isi alamat lokasi terlebih dahulu').warning();
            return;
        }

        const url = new URL('https://www.google.com/maps/search/');
        url.searchParams.set('api', '1');
        url.searchParams.set('query', query);

        window.open(url.toString(), '_blank', 'noopener');
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const save = (button) => {
        const mapsInput = el('inv-location-maps');
        const mapsEmpty = el('inv-location-maps-empty');

        if (mapsEmpty?.checked && mapsInput) {
            mapsInput.value = '';
        }

        if (mapsInput && mapsInput.value.trim().length > 0 && !MAPS_PATTERN.test(mapsInput.value.trim())) {
            util.notify('Tautan Google Maps tidak dikenali. Salin lewat tombol "Bagikan" di Google Maps.').warning();
            mapsInput.focus();
            return;
        }

        const btn = util.disableButton(button);

        request(HTTP_PUT, '/api/invitation')
            .token(session.getToken())
            .body({ data: collect() })
            .send()
            .then(() => {
                util.notify('Konten undangan tersimpan').success();
                load();
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @returns {void}
     */
    const init = () => {
        load().catch(() => {
            // ditangani request.js
        });
    };

    return {
        init,
        load,
        save,
        openMaps,
        addDressColor,
        removeDressColor,
        applyDressPreset,
        syncDressLabel,
        addStory,
        addQuote,
        removeRow,
    };
})();
