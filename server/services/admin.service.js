import { asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import {
    users, invitations, subscriptions, orders, comments, themes, plans, paymentAccounts,
} from '../db/schema.js';
import { AppError } from '../lib/error.js';
import { newId } from '../lib/ids.js';

/* ------------------------------------------------------------------ *
 * Tenants
 * ------------------------------------------------------------------ */

/**
 * @returns {Promise<object[]>}
 */
export const listTenants = async () => {
    const rows = await db.select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        isActive: users.isActive,
        emailVerifiedAt: users.emailVerifiedAt,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
        slug: invitations.slug,
        invitationStatus: invitations.status,
        endsAt: subscriptions.endsAt,
    })
        .from(users)
        .leftJoin(invitations, eq(invitations.userId, users.id))
        .leftJoin(subscriptions, eq(subscriptions.invitationId, invitations.id))
        .orderBy(desc(users.createdAt))
        .limit(500);

    // Dedup: satu user bisa punya beberapa baris karena join langganan.
    const seen = new Map();

    rows.forEach((row) => {
        if (seen.has(row.id)) {
            const prev = seen.get(row.id);

            if (row.endsAt && (!prev.endsAt || new Date(row.endsAt) > new Date(prev.endsAt))) {
                prev.endsAt = row.endsAt;
            }

            return;
        }

        seen.set(row.id, row);
    });

    return Array.from(seen.values()).map((row) => ({
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        is_active: Boolean(row.isActive),
        is_verified: Boolean(row.emailVerifiedAt),
        slug: row.slug,
        invitation_status: row.invitationStatus,
        ends_at: row.endsAt ? new Date(row.endsAt).toISOString() : null,
        created_at: new Date(row.createdAt).toISOString(),
        last_login_at: row.lastLoginAt ? new Date(row.lastLoginAt).toISOString() : null,
    }));
};

/**
 * @param {string} userId
 * @returns {Promise<{ status: boolean }>}
 */
export const toggleTenantActive = async (userId) => {
    const rows = await db.select({ isActive: users.isActive, role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    if (!rows[0]) {
        throw AppError.notFound('Pengguna tidak ditemukan.');
    }

    if (rows[0].role === 'super_admin') {
        throw AppError.forbidden('Akun super admin tidak dapat dinonaktifkan dari sini.');
    }

    await db.update(users).set({ isActive: !rows[0].isActive }).where(eq(users.id, userId));

    return { status: true };
};

/* ------------------------------------------------------------------ *
 * Statistik platform
 * ------------------------------------------------------------------ */

/**
 * @returns {Promise<object>}
 */
export const platformStats = async () => {
    /**
     * @param {any} table
     * @returns {Promise<number>}
     */
    const count = async (table) => {
        const rows = await db.select({ value: sql`count(*)`.mapWith(Number) }).from(table);
        return rows[0]?.value ?? 0;
    };

    const revenueRows = await db.select({
        value: sql`coalesce(sum(${orders.amount}), 0)`.mapWith(Number),
    }).from(orders).where(eq(orders.status, 'paid'));

    const pendingRows = await db.select({ value: sql`count(*)`.mapWith(Number) })
        .from(orders)
        .where(eq(orders.status, 'awaiting_verification'));

    return {
        tenants: await count(users),
        invitations: await count(invitations),
        published: (await db.select({ value: sql`count(*)`.mapWith(Number) })
            .from(invitations)
            .where(eq(invitations.status, 'published')))[0]?.value ?? 0,
        themes: await count(themes),
        plans: await count(plans),
        payment_accounts: await count(paymentAccounts),
        comments: await count(comments),
        orders_pending: pendingRows[0]?.value ?? 0,
        revenue: revenueRows[0]?.value ?? 0,
    };
};

/**
 * @returns {Promise<object[]>}
 */
export const recentOrders = async () => {
    const rows = await db.select()
        .from(orders)
        .orderBy(desc(orders.createdAt))
        .limit(10);

    return rows.map((row) => ({
        id: row.id,
        code: row.code,
        amount: row.amount,
        currency: row.currency,
        status: row.status,
        created_at: new Date(row.createdAt).toISOString(),
    }));
};

/* ------------------------------------------------------------------ *
 * Katalog: tema
 * ------------------------------------------------------------------ */

/**
 * @param {object} payload
 * @returns {Promise<any>}
 */
export const createTheme = async (payload) => {
    const existing = await db.select({ id: themes.id }).from(themes).where(eq(themes.slug, payload.slug)).limit(1);

    if (existing[0]) {
        throw AppError.conflict('Slug tema sudah dipakai.');
    }

    const [created] = await db.insert(themes).values({
        id: newId('thm'),
        slug: payload.slug,
        name: payload.name,
        description: payload.description ?? null,
        cssFile: payload.css_file ?? `/css/themes/${payload.slug}.css`,
        thumbnail: payload.thumbnail ?? `/assets/themes/${payload.slug}.webp`,
        tokens: payload.tokens ?? {},
        isPremium: payload.is_premium ?? false,
        isActive: payload.is_active ?? true,
        sortOrder: payload.sort_order ?? 0,
    }).returning();

    return created;
};

/**
 * @param {string} id
 * @param {object} payload
 * @returns {Promise<any>}
 */
export const updateTheme = async (id, payload) => {
    const patch = {};

    if (payload.slug !== undefined) {
        patch.slug = payload.slug;
    }
    if (payload.name !== undefined) {
        patch.name = payload.name;
    }
    if (payload.description !== undefined) {
        patch.description = payload.description;
    }
    if (payload.css_file !== undefined) {
        patch.cssFile = payload.css_file;
    }
    if (payload.thumbnail !== undefined) {
        patch.thumbnail = payload.thumbnail;
    }
    if (payload.tokens !== undefined) {
        patch.tokens = payload.tokens;
    }
    if (payload.is_premium !== undefined) {
        patch.isPremium = payload.is_premium;
    }
    if (payload.is_active !== undefined) {
        patch.isActive = payload.is_active;
    }
    if (payload.sort_order !== undefined) {
        patch.sortOrder = payload.sort_order;
    }

    const [updated] = await db.update(themes).set(patch).where(eq(themes.id, id)).returning();

    if (!updated) {
        throw AppError.notFound('Tema tidak ditemukan.');
    }

    return updated;
};

/**
 * Tema tidak dihapus permanen bila masih dipakai undangan —
 * cukup dinonaktifkan agar riwayat penyewa tidak rusak.
 * @param {string} id
 * @returns {Promise<{ status: boolean, deactivated: boolean }>}
 */
export const removeTheme = async (id) => {
    const used = await db.select({ value: sql`count(*)`.mapWith(Number) })
        .from(invitations)
        .where(eq(invitations.themeId, id));

    if ((used[0]?.value ?? 0) > 0) {
        await db.update(themes).set({ isActive: false }).where(eq(themes.id, id));
        return { status: true, deactivated: true };
    }

    await db.delete(themes).where(eq(themes.id, id));
    return { status: true, deactivated: false };
};

/* ------------------------------------------------------------------ *
 * Katalog: paket
 * ------------------------------------------------------------------ */

/**
 * @param {object} payload
 * @returns {Promise<any>}
 */
export const createPlan = async (payload) => {
    const existing = await db.select({ id: plans.id }).from(plans).where(eq(plans.code, payload.code)).limit(1);

    if (existing[0]) {
        throw AppError.conflict('Kode paket sudah dipakai.');
    }

    const [created] = await db.insert(plans).values({
        id: newId('pln'),
        code: payload.code,
        name: payload.name,
        description: payload.description ?? null,
        durationDays: payload.duration_days,
        price: payload.price,
        currency: payload.currency ?? 'IDR',
        isActive: payload.is_active ?? true,
        sortOrder: payload.sort_order ?? 0,
    }).returning();

    return created;
};

/**
 * @param {string} id
 * @param {object} payload
 * @returns {Promise<any>}
 */
export const updatePlan = async (id, payload) => {
    const patch = {};

    if (payload.code !== undefined) {
        patch.code = payload.code;
    }
    if (payload.name !== undefined) {
        patch.name = payload.name;
    }
    if (payload.description !== undefined) {
        patch.description = payload.description;
    }
    if (payload.duration_days !== undefined) {
        patch.durationDays = payload.duration_days;
    }
    if (payload.price !== undefined) {
        patch.price = payload.price;
    }
    if (payload.currency !== undefined) {
        patch.currency = payload.currency;
    }
    if (payload.is_active !== undefined) {
        patch.isActive = payload.is_active;
    }
    if (payload.sort_order !== undefined) {
        patch.sortOrder = payload.sort_order;
    }

    const [updated] = await db.update(plans).set(patch).where(eq(plans.id, id)).returning();

    if (!updated) {
        throw AppError.notFound('Paket tidak ditemukan.');
    }

    return updated;
};

/**
 * @param {string} id
 * @returns {Promise<{ status: boolean, deactivated: boolean }>}
 */
export const removePlan = async (id) => {
    const used = await db.select({ value: sql`count(*)`.mapWith(Number) })
        .from(orders)
        .where(eq(orders.planId, id));

    if ((used[0]?.value ?? 0) > 0) {
        await db.update(plans).set({ isActive: false }).where(eq(plans.id, id));
        return { status: true, deactivated: true };
    }

    await db.delete(plans).where(eq(plans.id, id));
    return { status: true, deactivated: false };
};

/* ------------------------------------------------------------------ *
 * Akun pembayaran
 * ------------------------------------------------------------------ */

/**
 * @returns {Promise<object[]>}
 */
export const listAccounts = async () => {
    const rows = await db.select()
        .from(paymentAccounts)
        .orderBy(asc(paymentAccounts.sortOrder));

    return rows.map((row) => ({
        id: row.id,
        method: row.method,
        label: row.label,
        bank_name: row.bankName,
        account_number: row.accountNumber,
        account_name: row.accountName,
        qris_image: row.qrisImage,
        instructions: row.instructions,
        is_active: Boolean(row.isActive),
        sort_order: row.sortOrder,
    }));
};

/**
 * @param {object} payload
 * @returns {Promise<any>}
 */
export const createAccount = async (payload) => {
    const [created] = await db.insert(paymentAccounts).values({
        id: newId('pay'),
        method: payload.method,
        label: payload.label,
        bankName: payload.bank_name ?? null,
        accountNumber: payload.account_number ?? null,
        accountName: payload.account_name ?? null,
        qrisImage: payload.qris_image ?? null,
        instructions: payload.instructions ?? null,
        isActive: payload.is_active ?? true,
        sortOrder: payload.sort_order ?? 0,
    }).returning();

    return created;
};

/**
 * @param {string} id
 * @param {object} payload
 * @returns {Promise<any>}
 */
export const updateAccount = async (id, payload) => {
    const patch = {};

    if (payload.method !== undefined) {
        patch.method = payload.method;
    }
    if (payload.label !== undefined) {
        patch.label = payload.label;
    }
    if (payload.bank_name !== undefined) {
        patch.bankName = payload.bank_name;
    }
    if (payload.account_number !== undefined) {
        patch.accountNumber = payload.account_number;
    }
    if (payload.account_name !== undefined) {
        patch.accountName = payload.account_name;
    }
    if (payload.qris_image !== undefined) {
        patch.qrisImage = payload.qris_image;
    }
    if (payload.instructions !== undefined) {
        patch.instructions = payload.instructions;
    }
    if (payload.is_active !== undefined) {
        patch.isActive = payload.is_active;
    }
    if (payload.sort_order !== undefined) {
        patch.sortOrder = payload.sort_order;
    }

    const [updated] = await db.update(paymentAccounts).set(patch).where(eq(paymentAccounts.id, id)).returning();

    if (!updated) {
        throw AppError.notFound('Akun pembayaran tidak ditemukan.');
    }

    return updated;
};

/**
 * @param {string} id
 * @returns {Promise<{ status: boolean }>}
 */
export const removeAccount = async (id) => {
    await db.delete(paymentAccounts).where(eq(paymentAccounts.id, id));
    return { status: true };
};
