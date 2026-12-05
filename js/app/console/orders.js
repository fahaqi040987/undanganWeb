import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST } from '../../connection/request.js';
import { esc, formatDate, formatMoney, orderBadge } from './shared.js';

export const orders = (() => {

    /**
     * @type {object[]}
     */
    let cache = [];

    /**
     * @type {string}
     */
    let filter = '';

    /**
     * @param {string} value
     * @returns {string}
     */
    const verifiedLabel = (value) => value ? 'Sudah diverifikasi' : 'Belum diverifikasi';

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const container = document.getElementById('orders-list');

        if (!container) {
            return;
        }

        const query = filter ? `?status=${encodeURIComponent(filter)}` : '';
        const res = await request(HTTP_GET, `/api/admin/orders${query}`)
            .token(session.getToken())
            .send();

        cache = Array.isArray(res.data) ? res.data : [];

        if (cache.length === 0) {
            util.safeInnerHTML(container, '<p class="text-secondary mb-0">Tidak ada pesanan.</p>');
            return;
        }

        util.safeInnerHTML(container, cache.map((order) => `
            <div class="border rounded-4 p-2 mb-2">
                <div class="d-flex justify-content-between align-items-start mb-1">
                    <p class="fw-bold mb-0" style="font-size: 0.9rem;">${esc(order.code)}</p>
                    ${orderBadge(order.status)}
                </div>
                <p class="mb-1 text-secondary" style="font-size: 0.8rem;">
                    ${formatMoney(order.amount, order.currency)} · ${order.duration_days} hari · ${formatDate(order.created_at)}
                </p>
                <p class="mb-1 text-secondary" style="font-size: 0.8rem;">${verifiedLabel(order.verified_at)}</p>
                ${order.tenant_note ? `<p class="mb-1 text-secondary" style="font-size: 0.8rem;">Catatan penyewa: ${esc(order.tenant_note)}</p>` : ''}
                <div class="d-flex gap-2 flex-wrap">
                    ${order.has_proof ? `<a class="btn btn-sm btn-outline-secondary rounded-4 py-0 px-2" style="font-size: 0.75rem;" href="/api/orders/${encodeURIComponent(order.id)}/proof" target="_blank" rel="noopener">Lihat bukti</a>` : ''}
                    ${order.status === 'pending' && !order.has_proof
                        ? `<button class="btn btn-sm btn-success rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.orders.markPaid(this, '${esc(order.id)}')"><i class="fa-solid fa-money-bill-wave me-1"></i>Tandai Lunas</button>`
                        : ''}
                    ${order.status !== 'paid' ? `<button class="btn btn-sm btn-outline-success rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.orders.openVerify('${esc(order.id)}')">Verifikasi</button>` : ''}
                </div>
            </div>`).join(''));
    };

    /**
     * @param {string} orderId
     * @returns {void}
     */
    const openVerify = (orderId) => {
        const order = cache.find((o) => o.id === orderId);
        const body = document.getElementById('verify-body');

        if (!order || !body) {
            return;
        }

        util.safeInnerHTML(body, `
            <div class="p-3 bg-theme-auto rounded-4 mb-3">
                <p class="mb-1" style="font-size: 0.85rem;">Kode Order</p>
                <p class="fw-bold mb-2">${esc(order.code)}</p>
                <p class="mb-1" style="font-size: 0.85rem;">Nominal</p>
                <p class="fw-bold mb-0" style="font-size: 1.3rem;">${formatMoney(order.amount, order.currency)}</p>
                <p class="mb-0 text-secondary mt-2" style="font-size: 0.8rem;">Durasi ${order.duration_days} hari</p>
            </div>
            <label class="form-label my-1" for="verify-note" style="font-size: 0.8rem;">Catatan (opsional)</label>
            <textarea class="form-control form-control-sm rounded-4 shadow-sm" id="verify-note" rows="2" maxlength="500"></textarea>
            <p class="text-secondary mt-2 mb-0" style="font-size: 0.78rem;">Menyetujui akan mengaktifkan/memperpanjang masa aktif undangan penyewa.</p>`);

        body.setAttribute('data-order-id', order.id);
        bs.modal('modal-verify').show();
    };

    /**
     * @param {HTMLButtonElement} button
     * @param {'approve'|'reject'} action
     * @returns {void}
     */
    const submit = (button, action) => {
        const body = document.getElementById('verify-body');
        const orderId = body?.getAttribute('data-order-id');
        const note = document.getElementById('verify-note')?.value?.trim() || null;

        if (!orderId) {
            return;
        }

        if (action === 'approve' && !util.ask('Setujui pembayaran ini dan aktifkan langganan?')) {
            return;
        }

        const btn = util.disableButton(button);

        request(HTTP_POST, `/api/admin/orders/${encodeURIComponent(orderId)}/verify`)
            .token(session.getToken())
            .body({ action, note })
            .send()
            .then(() => {
                util.notify(action === 'approve' ? 'Pesanan disetujui' : 'Pesanan ditolak').success();
                bs.modal('modal-verify').hide();
                load();
                document.dispatchEvent(new Event('undangan.console.refresh-stats'));
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * Tandai lunas tanpa bukti transfer (pembayaran dipastikan manual).
     * Memakai endpoint verifikasi yang sama, hanya dengan catatan eksplisit.
     * @param {HTMLButtonElement} button
     * @param {string} orderId
     * @returns {void}
     */
    const markPaid = (button, orderId) => {
        const order = cache.find((o) => o.id === orderId);

        if (!order) {
            return;
        }

        if (!util.ask(`Tandai ${order.code} sebagai LUNAS tanpa bukti transfer? Langganan penyewa akan diaktifkan.`)) {
            return;
        }

        const btn = util.disableButton(button);

        request(HTTP_POST, `/api/admin/orders/${encodeURIComponent(orderId)}/verify`)
            .token(session.getToken())
            .body({ action: 'approve', note: 'Diverifikasi manual tanpa bukti transfer' })
            .send()
            .then(() => {
                util.notify('Order ditandai lunas & langganan diaktifkan').success();
                load();
                document.dispatchEvent(new Event('undangan.console.refresh-stats'));
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {string} status
     * @returns {void}
     */
    const setFilter = (status) => {
        filter = status;

        document.querySelectorAll('[data-order-filter]').forEach((btn) => {
            btn.classList.toggle('active', btn.getAttribute('data-order-filter') === status);
        });

        load().catch(() => {
            // ditangani request.js
        });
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
        openVerify,
        approve: (btn) => submit(btn, 'approve'),
        reject: (btn) => submit(btn, 'reject'),
        setFilter,
        markPaid,
    };
})();
