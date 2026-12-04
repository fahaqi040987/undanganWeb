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
        ['inv-groom-photo', 'groom.photo'],

        ['inv-bride-name', 'bride.name'],
        ['inv-bride-order', 'bride.order'],
        ['inv-bride-father', 'bride.father'],
        ['inv-bride-mother', 'bride.mother'],
        ['inv-bride-photo', 'bride.photo'],

        ['inv-akad-date', 'events.akad.date'],
        ['inv-akad-start', 'events.akad.timeStart'],
        ['inv-akad-end', 'events.akad.timeEnd'],
        ['inv-resepsi-date', 'events.resepsi.date'],
        ['inv-resepsi-start', 'events.resepsi.timeStart'],
        ['inv-resepsi-end', 'events.resepsi.timeEnd'],

        ['inv-location-address', 'events.akad.address'],
        ['inv-location-maps', 'events.akad.mapsUrl'],

        ['inv-dresscode-note', 'dresscode.note'],
        ['inv-dresscode-colors', 'dresscode.colors'],

        ['inv-gift-bank-name', 'gift.bank.name'],
        ['inv-gift-bank-number', 'gift.bank.number'],
        ['inv-gift-bank-holder', 'gift.bank.holder'],
        ['inv-gift-qris', 'gift.qris'],
        ['inv-gift-phone', 'gift.phone'],
        ['inv-gift-address', 'gift.address'],

        ['inv-music', 'music'],
        ['inv-video', 'video'],
        ['inv-gallery', 'gallery'],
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

            if (id === 'inv-dresscode-colors') {
                input.value = Array.isArray(value) ? value.join(', ') : '';
                return;
            }

            if (id === 'inv-gallery') {
                input.value = Array.isArray(value) ? value.join('\n') : '';
                return;
            }

            input.value = value ?? '';
        });

        renderLists();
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

            if (id === 'inv-dresscode-colors') {
                setPath(data, path, input.value.split(',').map((v) => v.trim()).filter(Boolean));
                return;
            }

            if (id === 'inv-gallery') {
                setPath(data, path, input.value.split('\n').map((v) => v.trim()).filter(Boolean));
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
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const save = (button) => {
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
        addStory,
        addQuote,
        removeRow,
    };
})();
