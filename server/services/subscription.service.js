import { and, desc, eq, gt, lt, ne } from 'drizzle-orm';
import { db } from '../db/client.js';
import { subscriptions, invitations, plans } from '../db/schema.js';
import { newId } from '../lib/ids.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @param {any} sub
 * @param {any|null} [plan=null]
 * @returns {object}
 */
export const serialize = (sub, plan = null) => {
    const now = Date.now();
    const endsAt = sub.endsAt instanceof Date ? sub.endsAt : new Date(sub.endsAt);
    const daysRemaining = Math.max(0, Math.ceil((endsAt.getTime() - now) / DAY_MS));

    return {
        id: sub.id,
        invitation_id: sub.invitationId,
        plan_id: sub.planId,
        plan_name: plan?.name ?? null,
        order_id: sub.orderId,
        starts_at: new Date(sub.startsAt).toISOString(),
        ends_at: endsAt.toISOString(),
        status: sub.status,
        days_remaining: daysRemaining,
        is_active: sub.status === 'active' && endsAt.getTime() > now,
    };
};

/**
 * Langganan aktif (paling akhir berakhir) untuk satu undangan.
 * @param {string} invitationId
 * @returns {Promise<any|null>}
 */
export const getActive = async (invitationId) => {
    const rows = await db.select()
        .from(subscriptions)
        .where(and(
            eq(subscriptions.invitationId, invitationId),
            eq(subscriptions.status, 'active'),
            gt(subscriptions.endsAt, new Date()),
        ))
        .orderBy(desc(subscriptions.endsAt))
        .limit(1);

    return rows[0] ?? null;
};

/**
 * Ringkasan status langganan sebuah undangan.
 * @param {any} invitation
 * @returns {Promise<object>}
 */
export const summaryFor = async (invitation) => {
    const active = await getActive(invitation.id);

    if (!active) {
        return {
            is_active: false,
            status: 'none',
            days_remaining: 0,
            ends_at: null,
            starts_at: null,
            plan_name: null,
        };
    }

    const planRows = active.planId
        ? await db.select().from(plans).where(eq(plans.id, active.planId)).limit(1)
        : [];

    return serialize(active, planRows[0] ?? null);
};

/**
 * Aktifkan / perpanjang langganan.
 * Perpanjangan dihitung dari max(sekarang, ends_at yang masih aktif),
 * sehingga masa aktif tidak hangus bila diperpanjang lebih awal.
 *
 * @param {{ userId: string, invitationId: string, planId: string, orderId: string, durationDays: number }} input
 * @returns {Promise<any>}
 */
export const activate = async ({ userId, invitationId, planId, orderId, durationDays }) => {
    const current = await getActive(invitationId);
    const now = new Date();

    const startFrom = current
        ? new Date(Math.max(now.getTime(), new Date(current.endsAt).getTime()))
        : now;

    const endsAt = new Date(startFrom.getTime() + (durationDays * DAY_MS));

    const [created] = await db.insert(subscriptions).values({
        // Deterministik bila berasal dari order (mencegah baris ganda saat
        // approve dobel), acak bila aktivasi manual oleh admin.
        id: orderId ? `sub_${orderId}` : newId('sub'),
        userId,
        invitationId,
        planId,
        orderId,
        startsAt: startFrom,
        endsAt,
        status: 'active',
    }).returning();

    // Terbitkan undangan; published_at hanya diisi pada penerbitan pertama.
    // Undangan yang sedang ditangguhkan (suspended) TIDAK dibuka otomatis.
    const invRows = await db.select({ publishedAt: invitations.publishedAt, status: invitations.status })
        .from(invitations)
        .where(eq(invitations.id, invitationId))
        .limit(1);

    if (invRows[0]?.status !== 'suspended') {
        await db.update(invitations).set({
            status: 'published',
            publishedAt: invRows[0]?.publishedAt ?? now,
        }).where(eq(invitations.id, invitationId));
    }

    return created;
};

/**
 * Tandai langganan yang sudah lewat masa aktif.
 * @returns {Promise<{ expired: number, invitations: number }>}
 */
export const expireOverdue = async () => {
    const now = new Date();

    const expired = await db.update(subscriptions)
        .set({ status: 'expired' })
        .where(and(eq(subscriptions.status, 'active'), lt(subscriptions.endsAt, now)))
        .returning({ id: subscriptions.id, invitationId: subscriptions.invitationId });

    let changedInvitations = 0;

    for (const row of expired) {
        const stillActive = await getActive(row.invitationId);

        if (stillActive) {
            continue;
        }

        const updated = await db.update(invitations)
            .set({ status: 'expired' })
            .where(and(eq(invitations.id, row.invitationId), ne(invitations.status, 'expired')))
            .returning({ id: invitations.id });

        changedInvitations += updated.length;
    }

    return { expired: expired.length, invitations: changedInvitations };
};
