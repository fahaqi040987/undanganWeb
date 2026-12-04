import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { orders, auditLogs } from '../db/schema.js';
import { AppError } from '../lib/error.js';
import { newId } from '../lib/ids.js';
import * as planService from './plan.service.js';
import * as subscriptionService from './subscription.service.js';

const PAYMENT_DUE_HOURS = 24;

/**
 * Kode order yang mudah dibaca: INV-YYYYMMDD-XXXXX
 * @returns {string}
 */
const generateCode = () => {
    const d = new Date();
    const date = [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, '0'),
        String(d.getDate()).padStart(2, '0'),
    ].join('');

    const random = Math.random().toString(36).slice(2, 7).toUpperCase();

    return `INV-${date}-${random}`;
};

/**
 * @param {any} order
 * @returns {object}
 */
export const serialize = (order) => ({
    id: order.id,
    code: order.code,
    invitation_id: order.invitationId,
    plan_id: order.planId,
    theme_id: order.themeId,
    amount: order.amount,
    currency: order.currency,
    duration_days: order.durationDays,
    status: order.status,
    payment_method: order.paymentMethod,
    payment_account_id: order.paymentAccountId,
    has_proof: Boolean(order.proofFile),
    tenant_note: order.tenantNote,
    admin_note: order.adminNote,
    verified_at: order.verifiedAt ? new Date(order.verifiedAt).toISOString() : null,
    expires_at: order.expiresAt ? new Date(order.expiresAt).toISOString() : null,
    created_at: new Date(order.createdAt).toISOString(),
    updated_at: new Date(order.updatedAt).toISOString(),
});

/**
 * Buat order baru (status pending).
 * Nominal SELALU dihitung server-side dari tabel plans / theme_plans.
 *
 * @param {{ invitation: any, planId: string, paymentAccountId: string|null }} input
 * @returns {Promise<any>}
 */
export const create = async ({ invitation, planId, paymentAccountId = null }) => {
    const { plan, amount } = await planService.resolvePrice(planId, invitation.themeId);

    const [created] = await db.insert(orders).values({
        id: newId('ord'),
        code: generateCode(),
        userId: invitation.userId,
        invitationId: invitation.id,
        planId: plan.id,
        themeId: invitation.themeId,
        amount,
        currency: plan.currency,
        durationDays: plan.durationDays,
        status: 'pending',
        paymentAccountId,
        expiresAt: new Date(Date.now() + (PAYMENT_DUE_HOURS * 60 * 60 * 1000)),
    }).returning();

    return created;
};

/**
 * @param {string} id
 * @returns {Promise<any|null>}
 */
export const findById = async (id) => {
    const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    return rows[0] ?? null;
};

/**
 * @param {string} userId
 * @returns {Promise<object[]>}
 */
export const listForUser = async (userId) => {
    const rows = await db.select()
        .from(orders)
        .where(eq(orders.userId, userId))
        .orderBy(desc(orders.createdAt));

    return rows.map(serialize);
};

/**
 * @param {string|null} [status=null]
 * @returns {Promise<object[]>}
 */
export const listForAdmin = async (status = null) => {
    const rows = await db.select()
        .from(orders)
        .where(status ? eq(orders.status, status) : undefined)
        .orderBy(desc(orders.createdAt))
        .limit(200);

    return rows.map(serialize);
};

/**
 * @param {any} order
 * @param {string} proofFile
 * @param {string|null} [note=null]
 * @returns {Promise<any>}
 */
export const attachProof = async (order, proofFile, note = null) => {
    if (order.status === 'paid') {
        throw AppError.conflict('Order ini sudah dibayar.');
    }

    if (!['pending', 'awaiting_verification', 'rejected'].includes(order.status)) {
        throw AppError.conflict('Order tidak dapat menerima bukti pembayaran.');
    }

    const [updated] = await db.update(orders).set({
        proofFile,
        proofUploadedAt: new Date(),
        tenantNote: note,
        status: 'awaiting_verification',
        expiresAt: null,
    }).where(eq(orders.id, order.id)).returning();

    return updated;
};

/**
 * @param {{ actorId: string|null, action: string, targetId: string|null, meta?: object, ip?: string|null }} input
 * @returns {Promise<void>}
 */
export const writeAudit = async ({ actorId, action, targetId, meta = null, ip = null }) => {
    await db.insert(auditLogs).values({
        id: newId('aud'),
        actorId,
        action,
        targetType: 'order',
        targetId,
        meta,
        ip,
    });
};

/**
 * Verifikasi order oleh admin.
 * @param {{ order: any, admin: any, action: 'approve'|'reject', note: string|null, ip: string|null }} input
 * @returns {Promise<{ order: object, subscription: object|null }>}
 */
export const verify = async ({ order, admin, action, note = null, ip = null }) => {
    if (order.status === 'paid') {
        throw AppError.conflict('Order ini sudah diverifikasi sebelumnya.');
    }

    if (action === 'reject') {
        const [rejected] = await db.update(orders).set({
            status: 'rejected',
            adminNote: note,
            verifiedBy: admin.id,
            verifiedAt: new Date(),
        }).where(eq(orders.id, order.id)).returning();

        await writeAudit({
            actorId: admin.id,
            action: 'order.reject',
            targetId: order.id,
            meta: { note },
            ip,
        });

        return { order: serialize(rejected), subscription: null };
    }

    if (!['pending', 'awaiting_verification'].includes(order.status)) {
        throw AppError.conflict('Status order tidak memungkinkan untuk disetujui.');
    }

    const [paid] = await db.update(orders).set({
        status: 'paid',
        adminNote: note,
        verifiedBy: admin.id,
        verifiedAt: new Date(),
    }).where(eq(orders.id, order.id)).returning();

    const subscription = await subscriptionService.activate({
        userId: order.userId,
        invitationId: order.invitationId,
        planId: order.planId,
        orderId: order.id,
        durationDays: order.durationDays,
    });

    await writeAudit({
        actorId: admin.id,
        action: 'order.approve',
        targetId: order.id,
        meta: { duration_days: order.durationDays, amount: order.amount, note },
        ip,
    });

    return { order: serialize(paid), subscription };
};

/**
 * Order milik satu undangan yang masih menunggu pembayaran.
 * @param {string} invitationId
 * @returns {Promise<any|null>}
 */
export const findOpenForInvitation = async (invitationId) => {
    const rows = await db.select()
        .from(orders)
        .where(and(
            eq(orders.invitationId, invitationId),
            eq(orders.status, 'awaiting_verification'),
        ))
        .orderBy(desc(orders.createdAt))
        .limit(1);

    return rows[0] ?? null;
};
