import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST, HTTP_PATCH, HTTP_DELETE } from '../../connection/request.js';
import { esc, buildForm, readForm, formatMoney } from './shared.js';

export const plans = (() => {

    /**
     * @type {object[]}
     */
    let cache = [];

    const FIELDS = Object.freeze([
        { key: 'code', label: 'Kode Paket', placeholder: 'monthly-1' },
        { key: 'name', label: 'Nama Paket', placeholder: '1 Bulan' },
        { key: 'description', label: 'Deskripsi', type: 'textarea' },
        { key: 'duration_days', label: 'Durasi (hari)', type: 'number', min: '1', max: '3650', help: '30 = 1 bulan, 90 = 3 bulan, 365 = 1 tahun' },
        { key: 'price', label: 'Harga (IDR)', type: 'number', min: '0', step: '1000', help: 'Harga inilah yang tampil di dashboard penyewa.' },
        { key: 'is_active', label: 'Aktif', type: 'checkbox' },
        { key: 'sort_order', label: 'Urutan', type: 'number', min: '0', max: '9999' },
    ]);

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const container = document.getElementById('plans-list');

        if (!container) {
            return;
        }

        const res = await request(HTTP_GET, '/api/admin/plans')
            .token(session.getToken())
            .send();

        cache = Array.isArray(res.data) ? res.data : [];

        if (cache.length === 0) {
            util.safeInnerHTML(container, '<p class="text-secondary mb-0">Belum ada paket.</p>');
            return;
        }

        util.safeInnerHTML(container, cache.map((plan) => `
            <div class="border rounded-4 p-2 mb-2">
                <div class="d-flex justify-content-between align-items-start mb-1">
                    <div>
                        <p class="fw-bold mb-0" style="font-size: 0.9rem;">${esc(plan.name)}
                            ${plan.is_active ? '' : '<span class="badge text-bg-secondary subscription-badge ms-1">NONAKTIF</span>'}
                        </p>
                        <p class="text-secondary mb-0" style="font-size: 0.78rem;">${esc(plan.code)} · ${plan.duration_days} hari</p>
                    </div>
                    <p class="fw-bold mb-0" style="font-size: 1rem;">${formatMoney(plan.price, plan.currency)}</p>
                </div>
                <div class="d-flex gap-2 flex-wrap mt-1">
                    <button class="btn btn-sm btn-outline-primary rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.plans.openEdit('${esc(plan.id)}')">Edit harga</button>
                    <button class="btn btn-sm btn-outline-danger rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.plans.remove('${esc(plan.id)}')">Hapus</button>
                </div>
            </div>`).join(''));
    };

    /**
     * @param {string|null} planId
     * @returns {void}
     */
    const openForm = (planId) => {
        const plan = planId ? cache.find((p) => p.id === planId) : null;
        const body = document.getElementById('plan-form-body');
        const title = document.getElementById('plan-form-title');

        if (!body) {
            return;
        }

        if (title) {
            title.textContent = plan ? 'Edit Paket' : 'Paket Baru';
        }

        util.safeInnerHTML(body, buildForm(FIELDS, plan
            ? {
                code: plan.code,
                name: plan.name,
                description: plan.description ?? '',
                duration_days: plan.duration_days,
                price: plan.price,
                is_active: plan.is_active,
                sort_order: plan.sort_order,
            }
            : { is_active: true, sort_order: 0, duration_days: 30, price: 49000 }));

        body.setAttribute('data-plan-id', plan?.id ?? '');
        bs.modal('modal-plan-form').show();
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const save = (button) => {
        const body = document.getElementById('plan-form-body');
        const planId = body?.getAttribute('data-plan-id');
        const raw = readForm(body, FIELDS);

        const btn = util.disableButton(button);
        const isEdit = Boolean(planId);

        request(isEdit ? HTTP_PATCH : HTTP_POST, isEdit ? `/api/admin/plans/${encodeURIComponent(planId)}` : '/api/admin/plans')
            .token(session.getToken())
            .body({
                code: raw.code,
                name: raw.name,
                description: raw.description,
                duration_days: raw.duration_days,
                price: raw.price,
                is_active: Boolean(raw.is_active),
                sort_order: raw.sort_order ?? 0,
            })
            .send()
            .then(() => {
                util.notify(isEdit ? 'Paket diperbarui' : 'Paket dibuat').success();
                bs.modal('modal-plan-form').hide();
                load();
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {string} planId
     * @returns {void}
     */
    const remove = (planId) => {
        if (!util.ask('Hapus paket ini? Paket yang pernah dipakai akan dinonaktifkan.')) {
            return;
        }

        request(HTTP_DELETE, `/api/admin/plans/${encodeURIComponent(planId)}`)
            .token(session.getToken())
            .send()
            .then((res) => {
                util.notify(res.data?.deactivated ? 'Paket dinonaktifkan (pernah dipakai)' : 'Paket dihapus').success();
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
