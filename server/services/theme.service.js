import { asc, eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { themes } from '../db/schema.js';

/**
 * @param {any} theme
 * @returns {object}
 */
export const serialize = (theme) => ({
    id: theme.id,
    slug: theme.slug,
    name: theme.name,
    description: theme.description,
    css_file: theme.cssFile,
    thumbnail: theme.thumbnail,
    tokens: theme.tokens ?? {},
    is_premium: Boolean(theme.isPremium),
    is_active: Boolean(theme.isActive),
    sort_order: theme.sortOrder,
});

/**
 * Daftar tema aktif untuk publik (picker penyewa & undangan tamu).
 * @returns {Promise<object[]>}
 */
export const listActive = async () => {
    const rows = await db.select()
        .from(themes)
        .where(eq(themes.isActive, true))
        .orderBy(asc(themes.sortOrder), asc(themes.name));

    return rows.map(serialize);
};

/**
 * Daftar semua tema termasuk yang nonaktif (panel admin).
 * @returns {Promise<object[]>}
 */
export const listAll = async () => {
    const rows = await db.select()
        .from(themes)
        .orderBy(asc(themes.sortOrder), asc(themes.name));

    return rows.map(serialize);
};

/**
 * @param {string} id
 * @returns {Promise<any|null>}
 */
export const findById = async (id) => {
    const rows = await db.select().from(themes).where(eq(themes.id, id)).limit(1);
    return rows[0] ?? null;
};

/**
 * @param {string} slug
 * @returns {Promise<any|null>}
 */
export const findBySlug = async (slug) => {
    const rows = await db.select().from(themes).where(eq(themes.slug, slug)).limit(1);
    return rows[0] ?? null;
};
