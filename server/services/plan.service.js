import { asc, eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { plans, themePlans } from '../db/schema.js';
import { AppError } from '../lib/error.js';

/**
 * @param {any} plan
 * @param {number|null} [overridePrice=null]
 * @returns {object}
 */
export const serialize = (plan, overridePrice = null) => ({
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    duration_days: plan.durationDays,
    price: overridePrice ?? plan.price,
    base_price: plan.price,
    currency: plan.currency,
    is_active: Boolean(plan.isActive),
    sort_order: plan.sortOrder,
});

/**
 * Peta override harga untuk satu tema.
 * @param {string|null} themeId
 * @returns {Promise<Map<string, number>>}
 */
const overridesForTheme = async (themeId) => {
    const map = new Map();

    if (!themeId) {
        return map;
    }

    const rows = await db.select().from(themePlans).where(eq(themePlans.themeId, themeId));

    rows.forEach((row) => {
        if (row.price !== null && row.price !== undefined) {
            map.set(row.planId, row.price);
        }
    });

    return map;
};

/**
 * Daftar paket aktif beserta harga efektif (memperhitungkan override tema).
 * @param {string|null} [themeId=null]
 * @returns {Promise<object[]>}
 */
export const listActive = async (themeId = null) => {
    const rows = await db.select()
        .from(plans)
        .where(eq(plans.isActive, true))
        .orderBy(asc(plans.sortOrder), asc(plans.durationDays));

    const overrides = await overridesForTheme(themeId);

    return rows.map((plan) => serialize(plan, overrides.get(plan.id) ?? null));
};

/**
 * Daftar semua paket termasuk nonaktif (panel admin).
 * @returns {Promise<object[]>}
 */
export const listAll = async () => {
    const rows = await db.select()
        .from(plans)
        .orderBy(asc(plans.sortOrder), asc(plans.durationDays));

    return rows.map((plan) => serialize(plan));
};

/**
 * @param {string} id
 * @returns {Promise<any|null>}
 */
export const findById = async (id) => {
    const rows = await db.select().from(plans).where(eq(plans.id, id)).limit(1);
    return rows[0] ?? null;
};

/**
 * Harga final yang dipakai untuk membuat order.
 * DIHITUNG DI SERVER — tidak pernah menerima nominal dari klien.
 * @param {string} planId
 * @param {string|null} themeId
 * @returns {Promise<{ plan: any, amount: number }>}
 */
export const resolvePrice = async (planId, themeId) => {
    const plan = await findById(planId);

    if (!plan || !plan.isActive) {
        throw AppError.unprocessable('Paket tidak tersedia.', { plan_id: 'Paket tidak ditemukan atau nonaktif.' });
    }

    const overrides = await overridesForTheme(themeId);
    const amount = overrides.get(plan.id) ?? plan.price;

    return { plan, amount };
};
