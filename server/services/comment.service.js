import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../db/client.js';
import { comments, commentLikes } from '../db/schema.js';
import { AppError } from '../lib/error.js';
import { newId, newToken } from '../lib/ids.js';

const MAX_NAME = 50;
const MAX_COMMENT = 1000;

/**
 * Format tanggal untuk ditampilkan langsung oleh card.js.
 * @param {Date} date
 * @returns {string}
 */
const formatDate = (date) => new Date(date).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
}).replace(/\./g, ':');

/**
 * presence: 1 = hadir, 2 = berhalangan
 * @param {any} row
 * @param {any[]} [children=[]]
 * @returns {object}
 */
const serialize = (row, children = []) => ({
    uuid: row.id,
    own: row.own,
    name: row.name,
    presence: row.presence === 1,
    comment: row.comment ?? '',
    created_at: formatDate(row.createdAt),
    is_admin: Boolean(row.isAdmin),
    is_parent: children.length > 0 || row.parentId === null,
    gif_url: row.gifUrl,
    ip: row.ip,
    user_agent: row.userAgent,
    comments: children,
    like_count: row.likeCount,
});

/**
 * Daftar komentar induk + balasan, dengan paging berbasis offset.
 * @param {string} invitationId
 * @param {{ per?: number, next?: number }} opt
 * @returns {Promise<{ count: number, lists: object[] }>}
 */
export const list = async (invitationId, { per = 10, next = 0 } = {}) => {
    const limit = Math.min(Math.max(Number(per) || 10, 1), 50);
    const offset = Math.max(Number(next) || 0, 0);

    const countRows = await db.select({ value: sql`count(*)`.mapWith(Number) })
        .from(comments)
        .where(and(eq(comments.invitationId, invitationId), isNull(comments.parentId), isNull(comments.deletedAt)));

    const parents = await db.select()
        .from(comments)
        .where(and(
            eq(comments.invitationId, invitationId),
            isNull(comments.parentId),
            isNull(comments.deletedAt),
        ))
        .orderBy(desc(comments.createdAt))
        .limit(limit)
        .offset(offset);

    if (parents.length === 0) {
        return { count: countRows[0]?.value ?? 0, lists: [] };
    }

    const children = await db.select()
        .from(comments)
        .where(and(
            eq(comments.invitationId, invitationId),
            isNull(comments.deletedAt),
        ))
        .orderBy(asc(comments.createdAt));

    const grouped = new Map();

    children.forEach((row) => {
        if (!row.parentId) {
            return;
        }

        const list_ = grouped.get(row.parentId) ?? [];
        list_.push(row);
        grouped.set(row.parentId, list_);
    });

    return {
        count: countRows[0]?.value ?? 0,
        lists: parents.map((parent) => serialize(
            parent,
            (grouped.get(parent.id) ?? []).map((child) => serialize(child, [])),
        )),
    };
};

/**
 * @param {string} invitationId
 * @param {{ name: string, presence: boolean, comment: string|null, gifId: string|null, parentId?: string|null }} input
 * @param {{ ip: string|null, userAgent: string|null, isAdmin?: boolean }} meta
 * @returns {Promise<object>}
 */
export const create = async (invitationId, input, meta) => {
    const name = String(input.name ?? '').trim().slice(0, MAX_NAME);
    const body = input.comment === null || input.comment === undefined
        ? null
        : String(input.comment).trim().slice(0, MAX_COMMENT);

    if (name.length < 2) {
        throw AppError.unprocessable('Nama minimal 2 karakter.', { name: 'Nama minimal 2 karakter.' });
    }

    if (!body && !input.gifId) {
        throw AppError.unprocessable('Ucapan atau GIF wajib diisi.', { comment: 'Ucapan wajib diisi.' });
    }

    let parentId = input.parentId ?? null;

    if (parentId) {
        const parentRows = await db.select({ id: comments.id })
            .from(comments)
            .where(and(eq(comments.id, parentId), eq(comments.invitationId, invitationId)))
            .limit(1);

        if (parentRows.length === 0) {
            parentId = null;
        }
    }

    const [created] = await db.insert(comments).values({
        id: newId('cmt'),
        invitationId,
        parentId,
        name,
        presence: input.presence ? 1 : 2,
        comment: body,
        gifUrl: input.gifId ?? null,
        own: newToken(24),
        ip: meta.ip,
        userAgent: meta.userAgent,
        isAdmin: Boolean(meta.isAdmin),
    }).returning();

    return serialize(created, []);
};

/**
 * @param {string} own
 * @returns {Promise<any>}
 */
const requireByOwn = async (own) => {
    const rows = await db.select().from(comments).where(eq(comments.own, own)).limit(1);

    if (!rows[0]) {
        throw AppError.notFound('Komentar tidak ditemukan.');
    }

    return rows[0];
};

/**
 * @param {string} own
 * @param {{ presence: boolean|null, comment: string|null, gifId: string|null }} input
 * @returns {Promise<{ status: boolean }>}
 */
export const updateByOwn = async (own, input) => {
    const row = await requireByOwn(own);

    const patch = {};

    if (input.presence !== null && input.presence !== undefined) {
        patch.presence = input.presence ? 1 : 2;
    }

    if (input.comment !== null && input.comment !== undefined) {
        patch.comment = String(input.comment).trim().slice(0, MAX_COMMENT);
    }

    if (input.gifId !== null && input.gifId !== undefined) {
        patch.gifUrl = input.gifId;
    }

    if (Object.keys(patch).length > 0) {
        await db.update(comments).set(patch).where(eq(comments.id, row.id));
    }

    return { status: true };
};

/**
 * @param {string} own
 * @returns {Promise<{ status: boolean }>}
 */
export const removeByOwn = async (own) => {
    const row = await requireByOwn(own);

    await db.delete(comments).where(eq(comments.id, row.id));

    return { status: true };
};

/**
 * @param {string} commentId
 * @param {string} visitorKey
 * @param {string|null} ip
 * @returns {Promise<{ uuid: string }>}
 */
export const like = async (commentId, visitorKey, ip) => {
    const rows = await db.select({ id: comments.id })
        .from(comments)
        .where(eq(comments.id, commentId))
        .limit(1);

    if (!rows[0]) {
        throw AppError.notFound('Komentar tidak ditemukan.');
    }

    const existing = await db.select({ id: commentLikes.id })
        .from(commentLikes)
        .where(and(eq(commentLikes.commentId, commentId), eq(commentLikes.visitorKey, visitorKey)))
        .limit(1);

    if (existing[0]) {
        return { uuid: existing[0].id };
    }

    const [created] = await db.insert(commentLikes).values({
        id: newId('lke'),
        commentId,
        visitorKey,
        ip,
    }).returning();

    await db.update(comments)
        .set({ likeCount: sql`${comments.likeCount} + 1` })
        .where(eq(comments.id, commentId));

    return { uuid: created.id };
};

/**
 * @param {string} likeId
 * @returns {Promise<{ status: boolean }>}
 */
export const unlike = async (likeId) => {
    const rows = await db.select().from(commentLikes).where(eq(commentLikes.id, likeId)).limit(1);

    if (!rows[0]) {
        return { status: true };
    }

    await db.delete(commentLikes).where(eq(commentLikes.id, likeId));
    await db.update(comments)
        .set({ likeCount: sql`max(${comments.likeCount} - 1, 0)` })
        .where(eq(comments.id, rows[0].commentId));

    return { status: true };
};

/**
 * @param {string} invitationId
 * @returns {Promise<{ comments: number, likes: number, present: number, absent: number }>}
 */
export const stats = async (invitationId) => {
    const rows = await db.select({
        presence: comments.presence,
        total: sql`count(*)`.mapWith(Number),
    })
        .from(comments)
        .where(and(eq(comments.invitationId, invitationId), isNull(comments.deletedAt)))
        .groupBy(comments.presence);

    const likeRows = await db.select({ value: sql`count(*)`.mapWith(Number) })
        .from(commentLikes)
        .innerJoin(comments, eq(comments.id, commentLikes.commentId))
        .where(eq(comments.invitationId, invitationId));

    const total = rows.reduce((acc, row) => acc + row.total, 0);
    const present = rows.find((row) => row.presence === 1)?.total ?? 0;
    const absent = rows.find((row) => row.presence === 2)?.total ?? 0;

    return {
        comments: total,
        likes: likeRows[0]?.value ?? 0,
        present,
        absent,
    };
};

/**
 * Data untuk ekspor CSV.
 * @param {string} invitationId
 * @returns {Promise<object[]>}
 */
export const exportRows = async (invitationId) => {
    const rows = await db.select()
        .from(comments)
        .where(eq(comments.invitationId, invitationId))
        .orderBy(desc(comments.createdAt));

    return rows.map((row) => ({
        nama: row.name,
        kehadiran: row.presence === 1 ? 'Datang' : 'Berhalangan',
        ucapan: row.comment ?? '',
        suka: row.likeCount,
        perangkat: row.userAgent ?? '',
        ip: row.ip ?? '',
        waktu: formatDate(row.createdAt),
    }));
};
