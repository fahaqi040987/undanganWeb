import { util } from '../../common/util.js';

export const esc = util.escapeHtml;

/**
 * @param {number} amount
 * @param {string} [currency='IDR']
 * @returns {string}
 */
export const formatMoney = (amount, currency = 'IDR') => {
    const num = Number(amount ?? 0);

    return currency === 'IDR'
        ? `Rp${num.toLocaleString('id-ID')}`
        : `${currency} ${num.toLocaleString('id-ID')}`;
};

/**
 * @param {string|null} iso
 * @returns {string}
 */
export const formatDate = (iso) => {
    if (!iso) {
        return '-';
    }

    return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

export const ORDER_STATUS = Object.freeze({
    pending: { label: 'Menunggu bayar', cls: 'text-bg-secondary' },
    awaiting_verification: { label: 'Perlu verifikasi', cls: 'text-bg-warning' },
    paid: { label: 'Lunas', cls: 'text-bg-success' },
    rejected: { label: 'Ditolak', cls: 'text-bg-danger' },
    expired: { label: 'Kedaluwarsa', cls: 'text-bg-dark' },
    cancelled: { label: 'Dibatalkan', cls: 'text-bg-dark' },
});

/**
 * @param {string} status
 * @returns {string}
 */
export const orderBadge = (status) => {
    const meta = ORDER_STATUS[status] ?? { label: status, cls: 'text-bg-secondary' };

    return `<span class="badge ${meta.cls} subscription-badge">${esc(meta.label)}</span>`;
};

/**
 * Definisi input untuk form dinamis.
 * @typedef {{ key: string, label: string, type?: string, placeholder?: string,
 *             step?: string, min?: string, max?: string, help?: string,
 *             options?: {value: string, label: string}[] }} Field
 */

/**
 * Bangun HTML form dari definisi field.
 * @param {Field[]} fields
 * @param {object} [values={}]
 * @returns {string}
 */
export const buildForm = (fields, values = {}) => fields.map((f) => {
    const raw = values[f.key];
    const value = raw === null || raw === undefined ? '' : String(raw);
    const common = `id="field-${esc(f.key)}" data-field="${esc(f.key)}" class="form-control form-control-sm rounded-4 shadow-sm"`;

    let input = '';

    if (f.type === 'select') {
        const options = (f.options ?? []).map((opt) => {
            const selected = String(opt.value) === value ? ' selected' : '';
            return `<option value="${esc(opt.value)}"${selected}>${esc(opt.label)}</option>`;
        }).join('');

        input = `<select ${common}>${options}</select>`;
    } else if (f.type === 'checkbox') {
        const checked = value === 'true' || raw === true ? ' checked' : '';
        input = `<div class="form-check form-switch">
            <input class="form-check-input" type="checkbox" id="field-${esc(f.key)}" data-field="${esc(f.key)}"${checked}>
            <label class="form-check-label" for="field-${esc(f.key)}" style="font-size: 0.85rem;">${esc(f.label)}</label>
        </div>`;
    } else if (f.type === 'textarea') {
        input = `<textarea ${common} rows="2">${esc(value)}</textarea>`;
    } else {
        const attrs = [
            f.step ? `step="${esc(f.step)}"` : '',
            f.min !== undefined ? `min="${esc(f.min)}"` : '',
            f.max !== undefined ? `max="${esc(f.max)}"` : '',
            f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '',
        ].filter(Boolean).join(' ');

        input = `<input type="${esc(f.type ?? 'text')}" ${common} value="${esc(value)}" ${attrs}>`;
    }

    const label = f.type === 'checkbox'
        ? ''
        : `<label class="form-label my-1" for="field-${esc(f.key)}" style="font-size: 0.8rem;">${esc(f.label)}</label>`;
    const help = f.help
        ? `<small class="d-block text-secondary mb-1" style="font-size: 0.72rem;">${esc(f.help)}</small>`
        : '';

    return `<div class="mb-2">${label}${input}${help}</div>`;
}).join('');

/**
 * Baca nilai form berdasarkan definisi field.
 * @param {HTMLElement} container
 * @param {Field[]} fields
 * @returns {object}
 */
export const readForm = (container, fields) => {
    const out = {};

    fields.forEach((f) => {
        const el = container.querySelector(`[data-field="${f.key}"]`);

        if (!el) {
            return;
        }

        if (f.type === 'checkbox') {
            out[f.key] = el.checked;
            return;
        }

        const value = el.value.trim();

        if (f.type === 'number') {
            out[f.key] = value === '' ? null : Number(value);
            return;
        }

        out[f.key] = value === '' ? null : value;
    });

    return out;
};
