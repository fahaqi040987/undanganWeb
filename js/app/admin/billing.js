import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { storage } from '../../common/storage.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST } from '../../connection/request.js';

const STATUS_LABEL = Object.freeze({
    pending: 'Menunggu pembayaran',
    awaiting_verification: 'Menunggu verifikasi',
    paid: 'Lunas',
    rejected: 'Ditolak',
    expired: 'Kedaluwarsa',
    cancelled: 'Dibatalkan',
});

const STATUS_CLASS = Object.freeze({
    pending: 'text-bg-secondary',
    awaiting_verification: 'text-bg-warning',
    paid: 'text-bg-success',
    rejected: 'text-bg-danger',
    expired: 'text-bg-dark',
    cancelled: 'text-bg-dark',
});

export const billing = (() => {

    /**
     * @type {{ plans: object[], accounts: object[] }}
     */
    let catalog = { plans: [], accounts: [] };

    /**
     * @type {object|null}
     */
    let activeOrder = null;

    /**
     * @type {object[]}
     */
    let orderCache = [];

    /**
     * @param {number} amount
     * @param {string} [currency='IDR']
     * @returns {string}
     */
    const formatMoney = (amount, currency = 'IDR') => {
        const num = Number(amount ?? 0);

        return currency === 'IDR'
            ? `Rp${num.toLocaleString('id-ID')}`
            : `${currency} ${num.toLocaleString('id-ID')}`;
    };

    /**
     * @param {string} iso
     * @returns {string}
     */
    const formatDate = (iso) => {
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

    /* ---------------------------------------------------------------- *
     * Detail order + unggah bukti
     * ---------------------------------------------------------------- */

    /**
     * @param {object} order
     * @returns {void}
     */
    const renderOrderDetail = (order) => {
        const body = document.getElementById('order-detail-body');

        if (!body) {
            return;
        }

        util.safeInnerHTML(body, `
            <div class="p-3 bg-theme-auto rounded-4 mb-3">
                <p class="mb-1" style="font-size: 0.85rem;">Kode Order</p>
                <p class="fw-bold mb-2" style="font-size: 1.15rem; letter-spacing: 0.05em;">${util.escapeHtml(order.code)}</p>
                <p class="mb-1" style="font-size: 0.85rem;">Nominal</p>
                <p class="fw-bold mb-0" style="font-size: 1.35rem;">${formatMoney(order.amount, order.currency)}</p>
            </div>
            <p class="fw-bold mb-2" style="font-size: 0.9rem;">Unggah Bukti Pembayaran</p>
            <input type="file" class="form-control form-control-sm rounded-4 shadow-sm mb-2" id="proof-file" accept="image/jpeg,image/png,image/webp,application/pdf">
            <input type="text" class="form-control form-control-sm rounded-4 shadow-sm mb-3" id="proof-note" maxlength="200" placeholder="Catatan (opsional)">
            <div class="d-grid">
                <button class="btn btn-primary btn-sm rounded-4 shadow-sm" onclick="undangan.admin.billing.uploadProof(this)" data-offline-disabled="false">
                    <i class="fa-solid fa-upload me-2"></i>Kirim Bukti
                </button>
            </div>`);

        bs.modal('modal-order-detail').show();
    };

    /**
     * @returns {Promise<void>}
     */
    const loadOrders = async () => {
        const container = document.getElementById('order-list');

        if (!container) {
            return;
        }

        const res = await request(HTTP_GET, '/api/orders')
            .token(session.getToken())
            .send();

        const orders = Array.isArray(res.data) ? res.data : [];
        orderCache = orders;

        if (orders.length === 0) {
            util.safeInnerHTML(container, '<p class="text-secondary mb-0" style="font-size: 0.85rem;">Belum ada pesanan.</p>');
            return;
        }

        util.safeInnerHTML(container, orders.map((order) => `
            <div class="border rounded-4 p-2 mb-2">
                <div class="d-flex justify-content-between align-items-start mb-1">
                    <p class="fw-bold mb-0" style="font-size: 0.85rem;">${util.escapeHtml(order.code)}</p>
                    <span class="badge ${STATUS_CLASS[order.status] ?? 'text-bg-secondary'} subscription-badge">${STATUS_LABEL[order.status] ?? order.status}</span>
                </div>
                <p class="mb-1 text-secondary" style="font-size: 0.8rem;">${formatMoney(order.amount, order.currency)} · ${order.duration_days} hari · ${formatDate(order.created_at)}</p>
                ${order.admin_note ? `<p class="mb-1 text-danger" style="font-size: 0.8rem;">Catatan admin: ${util.escapeHtml(order.admin_note)}</p>` : ''}
                <div class="d-flex gap-2">
                    ${order.has_proof ? `<a class="btn btn-sm btn-outline-secondary rounded-4 py-0 px-2" style="font-size: 0.75rem;" href="/api/orders/${encodeURIComponent(order.id)}/proof" target="_blank" rel="noopener">Lihat bukti</a>` : ''}
                    ${['pending', 'rejected'].includes(order.status) ? `<button class="btn btn-sm btn-outline-primary rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.admin.billing.resumeOrder('${util.escapeHtml(order.id)}')">Unggah bukti</button>` : ''}
                </div>
            </div>`).join(''));
    };

    /**
     * @returns {Promise<void>}
     */
    const loadStatus = async () => {
        const box = document.getElementById('subscription-status');

        if (!box) {
            return;
        }

        const res = await request(HTTP_GET, '/api/subscription')
            .token(session.getToken())
            .send();

        const s = res.data;
        const badge = s.is_active
            ? '<span class="badge text-bg-success subscription-badge">AKTIF</span>'
            : '<span class="badge text-bg-secondary subscription-badge">BELUM AKTIF</span>';

        util.safeInnerHTML(box, `
            <div class="d-flex justify-content-between align-items-start mb-2">
                <p class="m-0 fw-bold"><i class="fa-solid fa-hourglass-half me-2"></i>Masa Aktif</p>
                ${badge}
            </div>
            <p class="mb-1" style="font-size: 1.6rem; font-weight: 700;">${s.is_active ? `${s.days_remaining} hari` : '—'}</p>
            <p class="mb-1 text-secondary" style="font-size: 0.85rem;">${s.is_active ? `Berakhir ${formatDate(s.ends_at)}` : 'Pilih paket di bawah untuk mengaktifkan undangan.'}</p>
            <p class="m-0 text-secondary" style="font-size: 0.85rem;">Status undangan: <strong>${util.escapeHtml(s.invitation_status ?? '-')}</strong></p>`);
    };

    /* ---------------------------------------------------------------- *
     * Katalog paket
     * ---------------------------------------------------------------- */

    /**
     * @returns {void}
     */
    const renderPlans = () => {
        const container = document.getElementById('plan-grid');

        if (!container) {
            return;
        }

        if (catalog.plans.length === 0) {
            util.safeInnerHTML(container, '<div class="col-12"><p class="text-secondary mb-0">Belum ada paket aktif. Hubungi admin.</p></div>');
            return;
        }

        util.safeInnerHTML(container, catalog.plans.map((plan) => `
            <div class="col-12 col-md-6">
                <div class="card h-100 border-0 shadow-sm">
                    <div class="card-body p-3">
                        <div class="d-flex justify-content-between align-items-start mb-1">
                            <p class="fw-bold m-0" style="font-size: 1rem;">${util.escapeHtml(plan.name)}</p>
                            <span class="badge text-bg-secondary subscription-badge">${plan.duration_days} hari</span>
                        </div>
                        <p class="text-secondary mb-2" style="font-size: 0.8rem;">${util.escapeHtml(plan.description ?? '')}</p>
                        <p class="fw-bold mb-2" style="font-size: 1.35rem;">${formatMoney(plan.price, plan.currency)}</p>
                        ${plan.price !== plan.base_price ? `<p class="text-secondary mb-2" style="font-size: 0.75rem;"><del>${formatMoney(plan.base_price, plan.currency)}</del> harga khusus tema</p>` : ''}
                        <button class="btn btn-primary btn-sm rounded-4 shadow-sm w-100" onclick="undangan.admin.billing.checkout(this, '${util.escapeHtml(plan.id)}')" data-offline-disabled="false">
                            <i class="fa-solid fa-cart-shopping me-2"></i>Pilih Paket
                        </button>
                    </div>
                </div>
            </div>`).join(''));
    };

    /**
     * @returns {Promise<void>}
     */
    const loadCatalog = async () => {
        const themeId = storage('user').get('theme_id');
        const query = themeId ? `?theme_id=${encodeURIComponent(themeId)}` : '';
        const res = await request(HTTP_GET, `/api/catalog${query}`).send();

        catalog = {
            plans: Array.isArray(res.data?.plans) ? res.data.plans : [],
            accounts: Array.isArray(res.data?.payment_accounts) ? res.data.payment_accounts : [],
        };

        renderPlans();
    };

    /* ---------------------------------------------------------------- *
     * Checkout
     * ---------------------------------------------------------------- */

    /**
     * @param {HTMLButtonElement} button
     * @param {string} planId
     * @returns {void}
     */
    const checkout = (button, planId) => {
        void button;

        const plan = catalog.plans.find((p) => p.id === planId);
        const body = document.getElementById('checkout-body');

        if (!plan || !body) {
            return;
        }

        const accounts = catalog.accounts.map((acc) => `
            <div class="form-check mb-2">
                <input class="form-check-input" type="radio" name="payment-account" id="pay-${util.escapeHtml(acc.id)}" value="${util.escapeHtml(acc.id)}">
                <label class="form-check-label" for="pay-${util.escapeHtml(acc.id)}" style="font-size: 0.9rem;">
                    <strong>${util.escapeHtml(acc.label)}</strong>
                    ${acc.account_number ? `<span class="d-block text-secondary" style="font-size: 0.8rem;">${util.escapeHtml(acc.account_number)} — ${util.escapeHtml(acc.account_name ?? '')}</span>` : ''}
                    ${acc.instructions ? `<span class="d-block text-secondary" style="font-size: 0.8rem;">${util.escapeHtml(acc.instructions)}</span>` : ''}
                </label>
            </div>`).join('');

        util.safeInnerHTML(body, `
            <div class="p-3 bg-theme-auto rounded-4 mb-3">
                <p class="mb-1 fw-bold">${util.escapeHtml(plan.name)}</p>
                <p class="mb-0 text-secondary" style="font-size: 0.85rem;">Masa aktif ${plan.duration_days} hari</p>
                <p class="mb-0 fw-bold" style="font-size: 1.35rem;">${formatMoney(plan.price, plan.currency)}</p>
            </div>
            <p class="fw-bold mb-2" style="font-size: 0.9rem;">Metode Pembayaran</p>
            ${accounts || '<p class="text-secondary" style="font-size: 0.85rem;">Belum ada metode pembayaran. Hubungi admin.</p>'}
            <p class="text-secondary mt-3 mb-0" style="font-size: 0.8rem;">Setelah menekan Buat Pesanan, Anda akan mendapat kode order dan dapat mengunggah bukti transfer.</p>`);

        body.setAttribute('data-plan-id', planId);
        bs.modal('modal-checkout').show();
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const createOrder = (button) => {
        const body = document.getElementById('checkout-body');
        const planId = body?.getAttribute('data-plan-id');
        const selected = document.querySelector('input[name="payment-account"]:checked');

        if (!planId) {
            return;
        }

        const btn = util.disableButton(button);

        request(HTTP_POST, '/api/orders')
            .token(session.getToken())
            .body({
                plan_id: planId,
                payment_account_id: selected ? selected.value : null,
            })
            .send()
            .then((res) => {
                activeOrder = res.data;
                bs.modal('modal-checkout').hide();
                renderOrderDetail(activeOrder);
                loadOrders();
                util.notify('Pesanan dibuat. Silakan unggah bukti pembayaran.').success();
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const uploadProof = (button) => {
        if (!activeOrder) {
            return;
        }

        const input = document.getElementById('proof-file');
        const note = document.getElementById('proof-note');
        const file = input?.files?.[0];

        if (!file) {
            util.notify('Pilih berkas bukti pembayaran terlebih dahulu').warning();
            return;
        }

        const formData = new FormData();
        formData.append('proof', file);

        if (note?.value) {
            formData.append('note', note.value);
        }

        const btn = util.disableButton(button);

        request(HTTP_POST, `/api/orders/${encodeURIComponent(activeOrder.id)}/proof`)
            .token(session.getToken())
            .bodyForm(formData)
            .withTimeout(120000)
            .send()
            .then((res) => {
                util.notify(res.message ?? 'Bukti terkirim').success();
                bs.modal('modal-order-detail').hide();
                loadOrders();
                loadStatus();
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {string} orderId
     * @returns {void}
     */
    const resumeOrder = (orderId) => {
        const order = orderCache.find((o) => o.id === orderId);

        if (!order) {
            util.notify('Order tidak ditemukan. Muat ulang halaman.').warning();
            return;
        }

        activeOrder = order;
        renderOrderDetail(order);
    };

    /**
     * @returns {void}
     */
    const init = () => {
        Promise.all([loadStatus(), loadCatalog(), loadOrders()]).catch(() => {
            // ditangani request.js
        });
    };

    return {
        init,
        checkout,
        createOrder,
        uploadProof,
        resumeOrder,
        loadStatus,
        loadOrders,
        loadCatalog,
        formatMoney,
    };
})();
