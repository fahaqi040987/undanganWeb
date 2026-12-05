import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { auditLogs } from '../db/schema.js';
import { newId } from '../lib/ids.js';

/**
 * Catat aksi administratif ke audit_logs.
 *
 * Dipakai bersama oleh alur order (verifikasi pembayaran) dan aksi manual
 * di portal admin (aktivasi langganan, verifikasi email).
 *
 * @param {{ actorId: string|null, action: string, targetType: string,
 *           targetId: string|null, meta?: object|null, ip?: string|null }} input
 * @returns {Promise<void>}
 */
export const writeAudit = async ({ actorId, action, targetType, targetId, meta = null, ip = null }) => {
    await db.insert(auditLogs).values({
        id: newId('aud'),
        actorId,
        action,
        targetType,
        targetId,
        meta,
        ip,
    });
};

/**
 * Riwayat audit terakhir untuk sebuah target (mis. satu penyewa).
 * @param {{ targetType: string, targetId: string, limit?: number }} input
 * @returns {Promise<object[]>}
 */
export const listForTarget = async ({ targetType, targetId, limit = 10 }) => {
    const rows = await db.select()
        .from(auditLogs)
        .where(and(eq(auditLogs.targetType, targetType), eq(auditLogs.targetId, targetId)))
        .orderBy(desc(auditLogs.createdAt))
        .limit(limit);

    return rows
        .map((row) => ({
            id: row.id,
            action: row.action,
            actor_id: row.actorId,
            meta: row.meta ?? null,
            ip: row.ip,
            created_at: new Date(row.createdAt).toISOString(),
        }));
};
