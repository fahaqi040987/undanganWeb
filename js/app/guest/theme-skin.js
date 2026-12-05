export const themeSkin = (() => {

    const LINK_ID = 'theme-skin';
    const DEFAULT_SLUG = 'elegant-rose';

    /**
     * @returns {HTMLLinkElement|null}
     */
    const getLink = () => document.getElementById(LINK_ID);

    /**
     * @returns {string|null}
     */
    const current = () => document.documentElement.getAttribute('data-theme');

    /**
     * Terapkan tema: set data-theme pada <html> dan tukar berkas CSS-nya.
     * @param {string} slug
     * @param {string|null} [cssFile=null]
     * @returns {string}
     */
    const apply = (slug, cssFile = null) => {
        const target = String(slug || DEFAULT_SLUG);
        // WAJIB absolut: halaman tamu berada di /u/:slug, sehingga path
        // relatif (./css/...) akan resolve ke /u/css/... dan 404.
        const href = cssFile ?? `/css/themes/${target}.css`;

        document.documentElement.setAttribute('data-theme', target);

        const link = getLink();
        if (link && link.getAttribute('href') !== href) {
            link.setAttribute('href', href);
        }

        return target;
    };

    /**
     * Preview lewat query string: ?theme=<slug>
     * @returns {string|null}
     */
    const applyFromQuery = () => {
        const slug = new URLSearchParams(window.location.search).get('theme');

        if (!slug) {
            return current();
        }

        return apply(slug);
    };

    return {
        DEFAULT_SLUG,
        apply,
        current,
        applyFromQuery,
    };
})();
