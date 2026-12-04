import { createHash } from 'node:crypto';
import { eq, or } from 'drizzle-orm';
import { db } from '../db/client.js';
import { invitations } from '../db/schema.js';
import { AppError } from '../lib/error.js';
import { extractBearer, verifyToken } from '../lib/jwt.js';
import * as themeService from '../services/theme.service.js';

/**
 * Ambil token tamu dari header x-access-key atau Authorization: Bearer.
 * @param {import('express').Request} req
 * @returns {string|null}
 */
const guestToken = (req) => {
    const accessKey = req.get('x-access-key');
    const queryKey = typeof req.query.k === 'string' ? req.query.k : null;
    const bearer = extractBearer(req);

    return (accessKey ?? queryKey ?? bearer ?? '').trim() || null;
};

/**
 * Middleware: kenali undangan dari access key (atau JWT pemilik).
 * Menempelkan req.invitation.
 * @type {import('express').RequestHandler}
 */
export const resolveGuestInvitation = async (req, res, next) => {
    const token = guestToken(req);

    if (!token) {
        return next(AppError.unauthorized('Access key tidak ditemukan.'));
    }

    // Access key (bukan JWT)
    if (token.split('.').length !== 3) {
        const rows = await db.select().from(invitations).where(eq(invitations.accessKey, token)).limit(1);

        if (!rows[0]) {
            return next(AppError.unauthorized('Access key tidak valid.'));
        }

        req.invitation = rows[0];
        return next();
    }

    // JWT: pemilik atau super admin
    const payload = verifyToken(token);
    const invRows = payload.role === 'super_admin'
        ? []
        : await db.select().from(invitations).where(eq(invitations.userId, payload.sub)).limit(1);

    if (invRows[0]) {
        req.invitation = invRows[0];
        return next();
    }

    return next(AppError.forbidden('Anda tidak memiliki akses ke undangan ini.'));
};

/**
 * Kunci unik pengunjung untuk deduplikasi like.
 * @param {import('express').Request} req
 * @returns {string}
 */
export const visitorKey = (req) => createHash('sha256')
    .update(`${req.ip ?? ''}|${req.get('user-agent') ?? ''}`)
    .digest('hex')
    .slice(0, 32);

/**
 * Payload GET /api/v2/config — dipakai js/common/session.js.
 * Semua kunci yang dibaca dashboard/komentar disertakan agar
 * frontend lama tetap berfungsi.
 * @param {any} invitation
 * @returns {Promise<object>}
 */
export const buildGuestConfig = async (invitation) => {
    const theme = invitation.themeId ? await themeService.findById(invitation.themeId) : null;

    return {
        tz: invitation.tz,
        tenor_key: invitation.tenorKey,
        is_filter: Boolean(invitation.isFilter),
        is_confetti_animation: Boolean(invitation.isConfettiAnimation),
        can_reply: Boolean(invitation.canReply),
        can_edit: Boolean(invitation.canEdit),
        can_delete: Boolean(invitation.canDelete),
        theme: theme
            ? { id: theme.id, slug: theme.slug, name: theme.name, css_file: theme.cssFile }
            : null,
    };
};

/**
 * Cari undangan berdasarkan access key atau slug (dipakai endpoint publik).
 * @param {string} key
 * @returns {Promise<any|null>}
 */
export const findByKeyOrSlug = async (key) => {
    const rows = await db.select()
        .from(invitations)
        .where(or(eq(invitations.accessKey, key), eq(invitations.slug, key)))
        .limit(1);

    return rows[0] ?? null;
};
