import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST, HTTP_PATCH, HTTP_DELETE } from '../../connection/request.js';
import { esc, buildForm, readForm } from './shared.js';

export const accounts = (() => {

    /**
     * @type {object[]}
     */
    let cache = [];

    const FIELDS = Object.freeze([
        {
            key: 'method',
            label: 'Metode',
            type: 'select',
            options: [
                { value: 'bank', label: 'Transfer Bank' },
                { value: 'qris', label: 'QRIS' },
            ],
        },
        { key: 'label', label: 'Label', placeholder: 'Transfer Bank BCA' },
        { key: 'bank_name', label: 'Nama Bank', placeholder: 'Bank Central Asia' },
        { key: 'account_number', label: 'Nomor Rekening', placeholder: '1234567890' },
        { key: 'account_name', label: 'Atas Nama', placeholder: 'Nama Pemilik Rekening' },
        { key: 'qris_image', label: 'URL Gambar QRIS', placeholder: '/assets/images/donate.png' },
        { key: 'instructions', label: 'Instruksi', type: 'textarea' },
        { key: 'is_active', label: 'Aktif', type: 'checkbox' },
        { key: 'sort_order', label: 'Urutan', type: 'number', min: '0', max: '9999' },
    ]);

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const container = document.getElementById('accounts-list');

        if (!container) {
            return;
        }

        const res = await request(HTTP_GET, '/api/admin/accounts')
            .token(session.getToken())
            .send();

        cache = Array.isArray(res.data) ? res.data : [];

        if (cache.length === 0) {
            util.safeInnerHTML(container, '<p class="text-secondary mb-0">Belum ada akun pembayaran.</p>');
            return;
        }

        util.safeInnerHTML(container, cache.map((acc) => `
            <div class="border rounded-4 p-2 mb-2">
                <div class="d-flex justify-content-between align-items-start mb-1">
                    <div>
                        <p class="fw-bold mb-0" style="font-size: 0.9rem;">${esc(acc.label)}
                            ${acc.is_active ? '' : '<span class="badge text-bg-secondary subscription-badge ms-1">NONAKTIF</span>'}
                        </p>
                        <p class="text-secondary mb-0" style="font-size: 0.78rem;">
                            ${esc(acc.method)}${acc.account_number ? ` · ${esc(acc.account_number)}` : ''}${acc.account_name ? ` · ${esc(acc.account_name)}` : ''}
                        </p>
                    </div>
                </div>
                <div class="d-flex gap-2 flex-wrap mt-1">
                    <button class="btn btn-sm btn-outline-primary rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.accounts.openEdit('${esc(acc.id)}')">Edit</button>
                    <button class="btn btn-sm btn-outline-danger rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.accounts.remove('${esc(acc.id)}')">Hapus</button>
                </div>
            </div>`).join(''));
    };

    /**
     * @param {string|null} accountId
     * @returns {void}
     */
    const openForm = (accountId) => {
        const acc = accountId ? cache.find((a) => a.id === accountId) : null;
        const body = document.getElementById('account-form-body');
        const title = document.getElementById('account-form-title');

        if (!body) {
            return;
        }

        if (title) {
            title.textContent = acc ? 'Edit Akun Pembayaran' : 'Akun Pembayaran Baru';
        }

        util.safeInnerHTML(body, buildForm(FIELDS, acc ?? { method: 'bank', is_active: true, sort_order: 0 }));
        body.setAttribute('data-account-id', acc?.id ?? '');
        bs.modal('modal-account-form').show();
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const save = (button) => {
        const body = document.getElementById('account-form-body');
        const accountId = body?.getAttribute('data-account-id');
        const raw = readForm(body, FIELDS);

        const btn = util.disableButton(button);
        const isEdit = Boolean(accountId);

        request(isEdit ? HTTP_PATCH : HTTP_POST, isEdit ? `/api/admin/accounts/${encodeURIComponent(accountId)}` : '/api/admin/accounts')
            .token(session.getToken())
            .body({
                method: raw.method,
                label: raw.label,
                bank_name: raw.bank_name,
                account_number: raw.account_number,
                account_name: raw.account_name,
                qris_image: raw.qris_image,
                instructions: raw.instructions,
                is_active: Boolean(raw.is_active),
                sort_order: raw.sort_order ?? 0,
            })
            .send()
            .then(() => {
                util.notify(isEdit ? 'Akun pembayaran diperbarui' : 'Akun pembayaran dibuat').success();
                bs.modal('modal-account-form').hide();
                load();
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {string} accountId
     * @returns {void}
     */
    const remove = (accountId) => {
        if (!util.ask('Hapus akun pembayaran ini?')) {
            return;
        }

        request(HTTP_DELETE, `/api/admin/accounts/${encodeURIComponent(accountId)}`)
            .token(session.getToken())
            .send()
            .then(() => {
                util.notify('Akun pembayaran dihapus').success();
                load();
            })
            .catch(() => {
                // ditangani request.js
            });
    };

    return {
        init: load,
        load,
        openCreate: () => openForm(null),
        openEdit: openForm,
        save,
        remove,
    };
})();
