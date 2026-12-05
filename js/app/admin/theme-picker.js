import { util } from '../../common/util.js';
import { bs } from '../../libs/bootstrap.js';
import { storage } from '../../common/storage.js';
import { session } from '../../common/session.js';
import { themeSkin } from '../guest/theme-skin.js';
import { request, HTTP_GET, HTTP_PUT } from '../../connection/request.js';

export const themePicker = (() => {

    /**
     * @type {object[]}
     */
    let themes = [];

    /**
     * @type {string|null}
     */
    let selectedId = null;

    /**
     * @returns {HTMLElement|null}
     */
    const grid = () => document.getElementById('theme-grid');

    /**
     * Pratinjau gradasi dari token tema.
     * @param {object} tokens
     * @returns {string}
     */
    const swatchBackground = (tokens) => {
        const bg = tokens.bgLight ?? '#ffffff';
        const accent = tokens.accent ?? '#eeeeee';
        const primary = tokens.primary ?? '#0d6efd';

        return `linear-gradient(135deg, ${bg} 0%, ${bg} 40%, ${accent} 40%, ${accent} 68%, ${primary} 68%, ${primary} 100%)`;
    };

    /**
     * @param {object} theme
     * @returns {string}
     */
    const cardTemplate = (theme) => {
        const tokens = theme.tokens ?? {};
        const badge = theme.is_premium
            ? '<span class="badge text-bg-warning subscription-badge ms-1">PREMIUM</span>'
            : '';

        return `<div class="col-6 col-lg-4">
            <div class="card h-100 border-0 shadow-sm theme-card${theme.id === selectedId ? ' is-selected' : ''}" data-theme-id="${util.escapeHtml(theme.id)}" role="button" tabindex="0">
                <div class="theme-swatch" style="${util.escapeHtml(swatchBackground(tokens))}"></div>
                <div class="card-body p-2">
                    <p class="fw-bold mb-1" style="font-size: 0.9rem;">${util.escapeHtml(theme.name)}${badge}</p>
                    <p class="mb-2 text-secondary" style="font-size: 0.75rem;">${util.escapeHtml(theme.description ?? '')}</p>
                    <div class="theme-swatch-dots">
                        <span class="theme-swatch-dot" style="background-color: ${util.escapeHtml(tokens.primary ?? '#0d6efd')}"></span>
                        <span class="theme-swatch-dot" style="background-color: ${util.escapeHtml(tokens.accent ?? '#eeeeee')}"></span>
                        <span class="theme-swatch-dot" style="background-color: ${util.escapeHtml(tokens.bgLight ?? '#ffffff')}"></span>
                    </div>
                </div>
            </div>
        </div>`;
    };

    /**
     * Tandai kartu terpilih tanpa render ulang seluruh grid.
     * @returns {void}
     */
    const markSelected = () => {
        grid()?.querySelectorAll('[data-theme-id]').forEach((card) => {
            card.classList.toggle('is-selected', card.getAttribute('data-theme-id') === selectedId);
        });
    };

    /**
     * Simpan tema pilihan ke server.
     * @param {string} themeId
     * @returns {Promise<void>}
     */
    const select = async (themeId) => {
        if (!themeId || themeId === selectedId) {
            return;
        }

        const previous = selectedId;
        selectedId = themeId;
        markSelected();

        try {
            await request(HTTP_PUT, '/api/invitation')
                .token(session.getToken())
                .body({ theme_id: themeId })
                .send();

            util.notify('Tema berhasil disimpan').success();
        } catch {
            selectedId = previous;
            markSelected();
        }
    };

    /**
     * @returns {void}
     */
    const render = () => {
        const container = grid();

        if (!container) {
            return;
        }

        if (themes.length === 0) {
            util.safeInnerHTML(container, '<div class="col-12"><p class="text-secondary mb-0">Belum ada tema aktif.</p></div>');
            return;
        }

        util.safeInnerHTML(container, themes.map(cardTemplate).join(''));

        container.querySelectorAll('[data-theme-id]').forEach((card) => {
            const handler = () => {
                select(card.getAttribute('data-theme-id'));
            };

            card.addEventListener('click', handler);
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handler();
                }
            });
        });
    };

    /**
     * Buka pratinjau tema pada iframe modal.
     * @param {string} [themeId=null] null = tema yang sedang tersimpan
     * @returns {void}
     */
    const preview = (themeId = null) => {
        const frame = document.getElementById('theme-preview-frame');
        const slug = storage('user').get('slug');

        if (!frame) {
            return;
        }

        if (!slug) {
            util.notify('Slug undangan belum tersedia. Muat ulang halaman.').warning();
            return;
        }

        const theme = themes.find((t) => t.id === (themeId ?? selectedId));
        const themeSlug = theme?.slug ?? themeSkin.DEFAULT_SLUG;

        // Cache-buster: memilih tema yang sama dua kali harus tetap memuat ulang iframe.
        frame.src = `/u/${encodeURIComponent(slug)}?theme=${encodeURIComponent(themeSlug)}&t=${Date.now()}`;
        bs.modal('modal-theme-preview').show();
    };

    /**
     * @param {string|null} [currentThemeId=null]
     * @returns {Promise<void>}
     */
    const load = async (currentThemeId = null) => {
        selectedId = currentThemeId;

        const res = await request(HTTP_GET, '/api/themes').send();
        themes = Array.isArray(res.data) ? res.data : [];

        render();
    };

    /**
     * @param {string|null} [currentThemeId=null]
     * @returns {void}
     */
    const init = (currentThemeId = null) => {
        load(currentThemeId).catch(() => {
            // pesan error sudah ditampilkan oleh request.js
        });
    };

    return {
        init,
        load,
        select,
        preview,
        render,
        getSelected: () => selectedId,
    };
})();
