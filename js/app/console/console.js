import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { theme } from '../../common/theme.js';
import { session } from '../../common/session.js';
import { pool, request, HTTP_GET, cacheRequest } from '../../connection/request.js';
import { esc, formatMoney, formatDate, orderBadge } from './shared.js';
import { orders } from './orders.js';
import { themes } from './themes.js';
import { plans } from './plans.js';
import { accounts } from './accounts.js';
import { tenants } from './tenants.js';

export const consoleApp = (() => {

    /**
     * @returns {Promise<void>}
     */
    const loadStats = async () => {
        const container = document.getElementById('stats-grid');

        if (!container) {
            return;
        }

        const res = await request(HTTP_GET, '/api/admin/stats')
            .token(session.getToken())
            .send();

        const s = res.data;
        const cards = [
            { label: 'Penyewa', value: s.tenants, icon: 'fa-users' },
            { label: 'Undangan', value: s.invitations, icon: 'fa-envelope-open-text' },
            { label: 'Terbit', value: s.published, icon: 'fa-circle-check' },
            { label: 'Perlu verifikasi', value: s.orders_pending, icon: 'fa-hourglass-half', warn: s.orders_pending > 0 },
            { label: 'Pendapatan', value: formatMoney(s.revenue), icon: 'fa-money-bill-wave' },
            { label: 'Ucapan', value: s.comments, icon: 'fa-comments' },
            { label: 'Tema', value: s.themes, icon: 'fa-palette' },
            { label: 'Paket', value: s.plans, icon: 'fa-tags' },
        ];

        util.safeInnerHTML(container, cards.map((card) => `
            <div class="col-6 col-lg-3 mb-2">
                <div class="p-3 bg-theme-auto rounded-4 shadow-sm h-100">
                    <div class="d-flex justify-content-between align-items-start">
                        <p class="text-secondary mb-1" style="font-size: 0.78rem;">${esc(card.label)}</p>
                        <i class="fa-solid ${esc(card.icon)} stat-card-icon ${card.warn ? 'text-warning' : 'text-secondary'}"></i>
                    </div>
                    <p class="fw-bold mb-0" style="font-size: 1.35rem;">${esc(String(card.value))}</p>
                </div>
            </div>`).join(''));

        const recent = document.getElementById('stats-recent-orders');

        if (recent) {
            const rows = Array.isArray(s.recent_orders) ? s.recent_orders : [];

            util.safeInnerHTML(recent, rows.length === 0
                ? '<p class="text-secondary mb-0" style="font-size: 0.85rem;">Belum ada pesanan.</p>'
                : rows.map((order) => `
                    <div class="d-flex justify-content-between align-items-center border-bottom py-1">
                        <div>
                            <p class="fw-bold mb-0" style="font-size: 0.8rem;">${esc(order.code)}</p>
                            <p class="text-secondary mb-0" style="font-size: 0.72rem;">${formatDate(order.created_at)}</p>
                        </div>
                        <div class="text-end">
                            <p class="fw-bold mb-1" style="font-size: 0.8rem;">${formatMoney(order.amount, order.currency)}</p>
                            ${orderBadge(order.status)}
                        </div>
                    </div>`).join(''));
        }
    };

    /**
     * Muat seluruh modul setelah login.
     * @returns {void}
     */
    const start = () => {
        loadStats().catch(() => {
            // ditangani request.js
        });
        orders.load().catch(() => {});
        themes.load().catch(() => {});
        plans.load().catch(() => {});
        accounts.load().catch(() => {});
        tenants.load().catch(() => {});
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const login = (button) => {
        const email = document.getElementById('consoleEmail');
        const password = document.getElementById('consolePassword');
        const btn = util.disableButton(button);

        // Dibungkus Promise.resolve agar error sinkron tetap memicu .finally
        // (kalau tidak, tombol tertahan di "Loading" selamanya).
        Promise.resolve()
            .then(() => session.login({ email: email.value, password: password.value }))
            .then((ok) => {
                if (!ok) {
                    return;
                }

                if (!session.isSuperAdmin()) {
                    session.logout();
                    util.notify('Akun ini bukan super admin').error();
                    return;
                }

                email.value = '';
                password.value = '';
                bs.modal('consoleLogin').hide();
                start();
            })
            .catch(() => {
                // pesan error sudah ditampilkan oleh request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @returns {Promise<void>}
     */
    const logout = async () => {
        if (!util.ask('Keluar dari panel admin?')) {
            return;
        }

        await pool.restart(cacheRequest);
        session.logout();
        bs.modal('consoleLogin').show();
    };

    /**
     * @returns {void}
     */
    const pageLoaded = () => {
        theme.spyTop();

        document.addEventListener('undangan.console.refresh-stats', () => {
            loadStats().catch(() => {});
        });

        if (session.isValid() && session.isSuperAdmin()) {
            bs.modal('consoleLogin').hide();
            start();
            return;
        }

        session.logout();
        bs.modal('consoleLogin').show();
    };

    /**
     * @returns {object}
     */
    const init = () => {
        theme.init();
        session.init('admin');

        window.addEventListener('load', () => pool.init(pageLoaded, []));

        return {
            util,
            theme,
            console: {
                login,
                logout,
                loadStats,
                orders,
                themes,
                plans,
                accounts,
                tenants,
            },
        };
    };

    return { init };
})();
