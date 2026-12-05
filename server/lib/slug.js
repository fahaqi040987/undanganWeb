/**
 * Ubah teks bebas menjadi slug ramah URL.
 * @param {string} input
 * @param {number} [maxLength=48]
 * @returns {string}
 */
export const slugify = (input, maxLength = 48) => {
    const base = String(input ?? '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, maxLength)
        .replace(/-+$/g, '');

    return base.length > 0 ? base : 'undangan';
};

/**
 * Slug dengan akhiran acak agar unik.
 * @param {string} base
 * @returns {string}
 */
export const slugWithSuffix = (base) => {
    const suffix = Math.random().toString(36).slice(2, 7);
    return `${slugify(base, 40)}-${suffix}`;
};
