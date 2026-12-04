import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { session } from '../../common/session.js';
import { request, HTTP_GET, HTTP_POST, HTTP_PATCH, HTTP_DELETE } from '../../connection/request.js';
import { esc, buildForm, readForm } from './shared.js';

export const themes = (() => {

    /**
     * @type {object[]}
     */
    let cache = [];

    const FIELDS = Object.freeze([
        { key: 'slug', label: 'Slug (dipakai nama berkas CSS)', placeholder: 'elegant-rose' },
        { key: 'name', label: 'Nama Tema', placeholder: 'Elegant Rose' },
        { key: 'description', label: 'Deskripsi', type: 'textarea' },
        { key: 'css_file', label: 'Berkas CSS', placeholder: '/css/themes/elegant-rose.css' },
        { key: 'thumbnail', label: 'Thumbnail', placeholder: '/assets/themes/elegant-rose.webp' },
        { key: 'is_premium', label: 'Tema premium', type: 'checkbox' },
        { key: 'is_active', label: 'Aktif', type: 'checkbox' },
        { key: 'sort_order', label: 'Urutan', type: 'number', min: '0', max: '9999' },
        { key: 'primary', label: 'Warna primer (token)', type: 'color' },
        { key: 'accent', label: 'Warna aksen (token)', type: 'color' },
        { key: 'bgLight', label: 'Latar terang (token)', type: 'color' },
    ]);

    /**
     * @returns {Promise<void>}
     */
    const load = async () => {
        const container = document.getElementById('themes-list');

        if (!container) {
            return;
        }

        const res = await request(HTTP_GET, '/api/admin/themes')
            .token(session.getToken())
            .send();

        cache = Array.isArray(res.data) ? res.data : [];

        util.safeInnerHTML(container, cache.map((theme) => {
            const tokens = theme.tokens ?? {};
            const swatch = `linear-gradient(135deg, ${esc(tokens.bgLight ?? '#ffffff')} 0%, ${esc(tokens.bgLight ?? '#ffffff')} 40%, ${esc(tokens.accent ?? '#eeeeee')} 40%, ${esc(tokens.accent ?? '#eeeeee')} 68%, ${esc(tokens.primary ?? '#0d6efd')} 68%)`;

            return `<div class="border rounded-4 p-2 mb-2">
                <div class="d-flex gap-2 align-items-start">
                    <div class="theme-swatch rounded-3 flex-shrink-0" style="width: 4rem; height: 3rem; background: ${swatch};"></div>
                    <div class="flex-grow-1">
                        <p class="fw-bold mb-1" style="font-size: 0.9rem;">${esc(theme.name)}
                            ${theme.is_premium ? '<span class="badge text-bg-warning subscription-badge ms-1">PREMIUM</span>' : ''}
                            ${theme.is_active ? '' : '<span class="badge text-bg-secondary subscription-badge ms-1">NONAKTIF</span>'}
                        </p>
                        <p class="text-secondary mb-1" style="font-size: 0.78rem;">${esc(theme.slug)} · ${esc(theme.css_file)}</p>
                        <div class="d-flex gap-2 flex-wrap">
                            <button class="btn btn-sm btn-outline-primary rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.themes.openEdit('${esc(theme.id)}')">Edit</button>
                            <button class="btn btn-sm btn-outline-danger rounded-4 py-0 px-2" style="font-size: 0.75rem;" onclick="undangan.console.themes.remove('${esc(theme.id)}')">Hapus</button>
                        </div>
                    </div>
                </div>
            </div>`;
        }).join('') || '<p class="text-secondary mb-0">Belum ada tema.</p>');
    };

    /**
     * @param {object} theme
     * @returns {object}
     */
    const toFormValues = (theme) => ({
        slug: theme.slug,
        name: theme.name,
        description: theme.description ?? '',
        css_file: theme.css_file,
        thumbnail: theme.thumbnail ?? '',
        is_premium: theme.is_premium,
        is_active: theme.is_active,
        sort_order: theme.sort_order,
        primary: theme.tokens?.primary ?? '#0d6efd',
        accent: theme.tokens?.accent ?? '#eeeeee',
        bgLight: theme.tokens?.bgLight ?? '#ffffff',
    });

    /**
     * @param {string|null} themeId
     * @returns {void}
     */
    const openForm = (themeId) => {
        const theme = themeId ? cache.find((t) => t.id === themeId) : null;
        const body = document.getElementById('theme-form-body');
        const title = document.getElementById('theme-form-title');

        if (!body) {
            return;
        }

        if (title) {
            title.textContent = theme ? 'Edit Tema' : 'Tema Baru';
        }

        util.safeInnerHTML(body, buildForm(FIELDS, theme ? toFormValues(theme) : { is_active: true, sort_order: 0 }));
        body.setAttribute('data-theme-id', theme?.id ?? '');
        bs.modal('modal-theme-form').show();
    };

    /**
     * @param {HTMLButtonElement} button
     * @returns {void}
     */
    const save = (button) => {
        const body = document.getElementById('theme-form-body');
        const themeId = body?.getAttribute('data-theme-id');
        const raw = readForm(body, FIELDS);

        const payload = {
            slug: raw.slug,
            name: raw.name,
            description: raw.description,
            css_file: raw.css_file ?? undefined,
            thumbnail: raw.thumbnail,
            is_premium: Boolean(raw.is_premium),
            is_active: Boolean(raw.is_active),
            sort_order: raw.sort_order ?? 0,
            tokens: {
                primary: raw.primary,
                accent: raw.accent,
                bgLight: raw.bgLight,
            },
        };

        const btn = util.disableButton(button);
        const isEdit = Boolean(themeId);

        request(isEdit ? HTTP_PATCH : HTTP_POST, isEdit ? `/api/admin/themes/${encodeURIComponent(themeId)}` : '/api/admin/themes')
            .token(session.getToken())
            .body(payload)
            .send()
            .then(() => {
                util.notify(isEdit ? 'Tema diperbarui' : 'Tema dibuat').success();
                bs.modal('modal-theme-form').hide();
                load();
            })
            .catch(() => {
                // ditangani request.js
            })
            .finally(() => btn.restore());
    };

    /**
     * @param {string} themeId
     * @returns {void}
     */
    const remove = (themeId) => {
        if (!util.ask('Hapus tema ini? Tema yang sedang dipakai akan dinonaktifkan.')) {
            return;
        }

        request(HTTP_DELETE, `/api/admin/themes/${encodeURIComponent(themeId)}`)
            .token(session.getToken())
            .send()
            .then((res) => {
                util.notify(res.data?.deactivated ? 'Tema dinonaktifkan (sedang dipakai)' : 'Tema dihapus').success();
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
