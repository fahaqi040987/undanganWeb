import { util } from '../../common/util.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST } from '../../connection/request.js';
import { esc, formatDate } from './shared.js';

export const tenants = (() => {

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const container = document.getElementById('tenants-list');

        if (!container) {
            return;
        }

        const res = await request(HTTP_GET, '/api/admin/tenants')
            .token(session.getToken())
            .send();

        const rows = Array.isArray(res.data) ? res.data : [];

        if (rows.length === 0) {
            util.safeInnerHTML(container, '<p class="text-secondary mb-0">Belum ada pengguna.</p>');
            return;
        }

        util.safeInnerHTML(container, rows.map((row) => `
            <div class="border rounded-4 p-2 mb-2">
                <div class="d-flex justify-content-between align-items-start mb-1">
                    <div>
                        <p class="fw-bold mb-0" style="font-size: 0.9rem;">${esc(row.name)}
                            <span class="badge text-bg-secondary subscription-badge ms-1">${esc(row.role)}</span>
                            ${row.is_active ? '' : '<span class="badge text-bg-danger subscription-badge ms-1">NONAKTIF</span>'}
                            ${row.is_verified ? '' : '<span class="badge text-bg-warning subscription-badge ms-1">BELUM VERIFIKASI</span>'}
                        </p>
                        <p class="text-secondary mb-0" style="font-size: 0.78rem;">${esc(row.email)}</p>
                        <p class="text-secondary mb-0" style="font-size: 0.75rem;">
                            ${row.slug ? `/u/${esc(row.slug)}` : 'belum ada undangan'}
                            ${row.invitation_status ? ` · ${esc(row.invitation_status)}` : ''}
                            ${row.ends_at ? ` · aktif s/d ${formatDate(row.ends_at)}` : ''}
                        </p>
                    </div>
                </div>
                <p class="text-secondary mb-1" style="font-size: 0.72rem;">Daftar ${formatDate(row.created_at)} · Login terakhir ${formatDate(row.last_login_at)}</p>
                ${row.role === 'tenant' ? `<button class="btn btn-sm btn-outline-${row.is_active ? 'danger' : 'success'} rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.tenants.toggle('${esc(row.id)}')">
                    ${row.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                </button>` : ''}
            </div>`).join(''));
    };

    /**
     * @param {string} userId
     * @returns {void}
     */
    const toggle = (userId) => {
        if (!util.ask('Ubah status aktif akun ini?')) {
            return;
        }

        request(HTTP_POST, `/api/admin/tenants/${encodeURIComponent(userId)}/toggle`)
            .token(session.getToken())
            .send()
            .then(() => {
                util.notify('Status akun diperbarui').success();
                load();
            })
            .catch(() => {
                // ditangani request.js
            });
    };

    return {
        init: load,
        load,
        toggle,
    };
})();
