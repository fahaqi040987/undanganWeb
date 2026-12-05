import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST } from '../../connection/request.js';
import { esc, formatDate } from './shared.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const tenants = (() => {

    /**
     * @type {object[]}
     */
    let cache = [];

    /**
     * @type {object[]}
     */
    let plans = [];

    /**
     * @type {string|null}
     */
    let activeUserId = null;

    /**
     * @param {HTMLElement|null} target
     * @param {string} markup
     * @returns {void}
     */
    const paint = (target, markup) => {
        if (target) {
            util.safeInnerHTML(target, markup);
        }
    };

    /**
     * @param {number} days
     * @returns {string}
     */
    const daysBadgeClass = (days) => {
        if (!days || days <= 0) {
            return 'text-bg-secondary';
        }

        if (days <= 7) {
            return 'text-bg-danger';
        }

        return days <= 30 ? 'text-bg-warning' : 'text-bg-success';
    };

    /**
     * @param {object} row
     * @returns {string}
     */
    const subscriptionLine = (row) => {
        if (!row.slug) {
            return '<span class="text-secondary">belum punya undangan</span>';
        }

        const active = Number(row.days_remaining) > 0;
        const badge = active
            ? `<span class="badge ${daysBadgeClass(row.days_remaining)} subscription-badge ms-1">${row.days_remaining} hari</span>`
            : '<span class="badge text-bg-secondary subscription-badge ms-1">tidak aktif</span>';

        const until = active ? ` · s/d ${formatDate(row.ends_at)}` : '';
        const plan = row.plan_name ? ` · ${esc(row.plan_name)}` : '';

        return `/u/${esc(row.slug)} · ${esc(row.invitation_status ?? '-')}${until}${plan} ${badge}`;
    };

    /**
     * @param {object} row
     * @returns {string}
     */
    const rowTemplate = (row) => {
        const verifyBadge = row.is_verified
            ? ''
            : '<span class="badge text-bg-warning subscription-badge ms-1">BELUM VERIFIKASI</span>';
        const inactiveBadge = row.is_active
            ? ''
            : '<span class="badge text-bg-danger subscription-badge ms-1">NONAKTIF</span>';

        const actions = row.role === 'tenant'
            ? `<div class="d-flex gap-1 flex-wrap mt-1">
                    <button class="btn btn-sm btn-primary rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.tenants.openGrant('${esc(row.id)}')">
                        <i class="fa-solid fa-crown me-1"></i>Aktifkan / Perpanjang
                    </button>
                    ${row.is_verified ? '' : `<button class="btn btn-sm btn-outline-warning rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.tenants.verifyEmail('${esc(row.id)}')">
                        <i class="fa-solid fa-envelope-circle-check me-1"></i>Verifikasi Email
                    </button>`}
                    <button class="btn btn-sm btn-outline-${row.is_active ? 'danger' : 'success'} rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.tenants.toggle('${esc(row.id)}')">
                        ${row.is_active ? 'Nonaktifkan' : 'Aktifkan akun'}
                    </button>
               </div>`
            : '';

        return `<div class="border rounded-4 p-2 mb-2">
            <p class="fw-bold mb-0" style="font-size: 0.9rem;">${esc(row.name)}
                <span class="badge text-bg-secondary subscription-badge ms-1">${esc(row.role)}</span>
                ${inactiveBadge}${verifyBadge}
            </p>
            <p class="text-secondary mb-0" style="font-size: 0.78rem;">${esc(row.email)}</p>
            <p class="text-secondary mb-0" style="font-size: 0.75rem;">${subscriptionLine(row)}</p>
            <p class="text-secondary mb-1" style="font-size: 0.72rem;">Daftar ${formatDate(row.created_at)} · Login terakhir ${formatDate(row.last_login_at)}</p>
            ${actions}
        </div>`;
    };

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const container = document.getElementById('tenants-list');

        if (!container) {
            return;
        }

        const [tenantRes, planRes] = await Promise.all([
            request(HTTP_GET, '/api/admin/tenants').token(session.getToken()).send(),
            request(HTTP_GET, '/api/admin/plans').token(session.getToken()).send(),
        ]);

        cache = Array.isArray(tenantRes.data) ? tenantRes.data : [];
        plans = Array.isArray(planRes.data) ? planRes.data : [];

        paint(container, cache.length === 0
            ? '<p class="text-secondary mb-0">Belum ada pengguna.</p>'
            : cache.map(rowTemplate).join(''));
    };

    /**
     * Hitung pratinjau tanggal berakhir (logika sama dengan server: aditif).
     * @param {object|null} row
     * @param {number} days
     * @returns {{ from: Date, to: Date }}
     */
    const previewDates = (row, days) => {
        const now = new Date();
        const current = row?.ends_at ? new Date(row.ends_at) : null;
        const from = current && current.getTime() > now.getTime() ? current : now;

        return { from, to: new Date(from.getTime() + (days * DAY_MS)) };
    };

    /**
     * @returns {void}
     */
    const renderPreview = () => {
        const target = document.getElementById('grant-preview');
        const row = cache.find((item) => item.id === activeUserId);

        if (!target || !row) {
            return;
        }

        const manual = document.getElementById('grant-manual')?.checked;
        const planId = document.getElementById('grant-plan')?.value ?? '';
        const manualDays = Number(document.getElementById('grant-days')?.value ?? 0);

        const plan = plans.find((item) => item.id === planId);
        const days = manual ? manualDays : (plan?.duration_days ?? 0);

        if (!days || days < 1) {
            paint(target, '<span class="text-secondary">Isi durasi untuk melihat pratinjau.</span>');
            return;
        }

        const { from, to } = previewDates(row, days);
        const before = row.ends_at && Number(row.days_remaining) > 0
            ? `berakhir sekarang <strong>${formatDate(row.ends_at)}</strong> → `
            : '';

        paint(target, `${before}berakhir menjadi <strong>${formatDate(to.toISOString())}</strong> (+${days} hari)<br><span class="text-secondary">dihitung dari ${formatDate(from.toISOString())}</span>`);
    };

    /**
     * Buka modal aktivasi / perpanjangan.
     * @param {string} userId
     * @returns {void}
     */
    const openGrant = (userId) => {
        const row = cache.find((item) => item.id === userId);
        const body = document.getElementById('grant-body');
        const title = document.getElementById('grant-title');

        if (!row || !body) {
            return;
        }

        activeUserId = userId;

        if (title) {
            title.textContent = `Aktifkan / Perpanjang — ${row.name}`;
        }

        const options = plans
            .filter((plan) => plan.is_active)
            .map((plan) => `<option value="${esc(plan.id)}">${esc(plan.name)} (${plan.duration_days} hari)</option>`)
            .join('');

        paint(body, `
            <div class="p-3 bg-theme-auto rounded-4 mb-3">
                <p class="mb-1" style="font-size: 0.85rem;">${esc(row.email)}</p>
                <p class="m-0 text-secondary" style="font-size: 0.8rem;">${subscriptionLine(row)}</p>
            </div>

            <label class="form-label my-1" for="grant-plan" style="font-size: 0.8rem;">Paket</label>
            <select class="form-select form-select-sm rounded-4 shadow-sm mb-2" id="grant-plan" onchange="undangan.console.tenants.preview()">
                ${options}
            </select>

            <div class="form-check mb-2">
                <input class="form-check-input" type="checkbox" id="grant-manual" onchange="undangan.console.tenants.toggleManual()">
                <label class="form-check-label" for="grant-manual" style="font-size: 0.8rem;">Gunakan durasi manual</label>
            </div>

            <div class="d-none mb-2" id="grant-days-wrap">
                <label class="form-label my-1" for="grant-days" style="font-size: 0.8rem;">Durasi (hari)</label>
                <input type="number" class="form-control form-control-sm rounded-4 shadow-sm" id="grant-days" min="1" max="3650" value="30" oninput="undangan.console.tenants.preview()">
            </div>

            <label class="form-label my-1" for="grant-note" style="font-size: 0.8rem;">Alasan / catatan (opsional)</label>
            <input type="text" class="form-control form-control-sm rounded-4 shadow-sm mb-3" id="grant-note" maxlength="300" placeholder="mis. transfer manual, bukti gagal diunggah">

            <div class="p-2 rounded-4" style="background-color: var(--bs-gray-200); color: var(--bs-gray-900);">
                <p class="m-0" style="font-size: 0.8rem;"><i class="fa-solid fa-calendar-check me-2"></i>Pratinjau</p>
                <p class="m-0" id="grant-preview" style="font-size: 0.8rem;"></p>
            </div>

            <p class="text-secondary mt-2 mb-0" style="font-size: 0.75rem;">Perpanjangan bersifat aditif — masa aktif yang masih berjalan tidak dipotong. Aksi ini dicatat di audit log.</p>`);

        renderPreview();
        bs.modal('modal-grant').show();
    };

    /**
     * @returns {void}
     */
    const toggleManual = () => {
        const manual = document.getElementById('grant-manual');
        const wrap = document.getElementById('grant-days-wrap');
        const select = document.getElementById('grant-plan');

        if (!manual || !wrap || !select) {
            return;
        }

        wrap.classList.toggle('d-none', !manual.checked);
        select.disabled = manual.checked;
        renderPreview();
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const grant = (button) => {
        const row = cache.find((item) => item.id === activeUserId);

        if (!row) {
            return;
        }

        const manual = document.getElementById('grant-manual')?.checked ?? false;
        const planId = document.getElementById('grant-plan')?.value ?? '';
        const durationDays = Number(document.getElementById('grant-days')?.value ?? 0);
        const note = document.getElementById('grant-note')?.value?.trim() || null;

        const days = manual ? durationDays : (plans.find((plan) => plan.id === planId)?.duration_days ?? 0);

        if (!days || days < 1) {
            util.notify('Durasi langganan tidak valid').warning();
            return;
        }

        const { to } = previewDates(row, days);

        if (!util.ask(`Aktifkan ${days} hari untuk ${row.name}? Berakhir ${formatDate(to.toISOString())}.`)) {
            return;
        }

        const btn = util.disableButton(button);

        request(HTTP_POST, `/api/admin/tenants/${encodeURIComponent(row.id)}/subscription`)
            .token(session.getToken())
            .body({
                plan_id: manual ? null : planId,
                duration_days: manual ? days : null,
                note,
            })
            .send()
            .then((res) => {
                util.notify(res.message ?? 'Langganan diaktifkan').success();
                bs.modal('modal-grant').hide();
                load();
                document.dispatchEvent(new Event('undangan.console.refresh-stats'));
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {string} userId
     * @returns {void}
     */
    const verifyEmail = (userId) => {
        const row = cache.find((item) => item.id === userId);

        if (!row || !util.ask(`Verifikasi email ${row.email} secara manual?`)) {
            return;
        }

        request(HTTP_POST, `/api/admin/tenants/${encodeURIComponent(userId)}/verify-email`)
            .token(session.getToken())
            .send()
            .then((res) => {
                util.notify(res.message ?? 'Email diverifikasi').success();
                load();
            })
            .catch(() => {
                // ditangani request.js
            });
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
        openGrant,
        toggleManual,
        preview: renderPreview,
        grant,
        verifyEmail,
        toggle,
    };
})();
