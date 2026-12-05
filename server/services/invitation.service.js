import { and, eq, ne, asc } from 'drizzle-orm';
import { db } from '../db/client.js';
import { invitations, themes } from '../db/schema.js';
import { AppError } from '../lib/error.js';
import { deepMerge } from '../lib/deep-merge.js';
import { newId, newToken } from '../lib/ids.js';
import { slugify, slugWithSuffix } from '../lib/slug.js';
import { defaultInvitationData } from '../lib/invitation-data.js';
import { config } from '../config.js';

const MAX_SLUG_ATTEMPTS = 6;

/**
 * Tema fallback bila penyewa belum memilih tema.
 */
export const DEFAULT_THEME_SLUG = 'elegant-rose';

/**
 * @param {string} slug
 * @param {string|null} [exceptId=null]
 * @returns {Promise<boolean>}
 */
export const isSlugTaken = async (slug, exceptId = null) => {
    const conditions = exceptId
        ? and(eq(invitations.slug, slug), ne(invitations.id, exceptId))
        : eq(invitations.slug, slug);

    const rows = await db.select({ id: invitations.id }).from(invitations).where(conditions).limit(1);

    return rows.length > 0;
};

/**
 * Slug unik berbasis nama pasangan / pengguna.
 * @param {{ groom?: string, bride?: string, fallback?: string }} opt
 * @returns {Promise<string>}
 */
export const generateUniqueSlug = async ({ groom, bride, fallback = 'undangan' }) => {
    const base = groom && bride
        ? slugify(`${groom}-${bride}`, 40)
        : slugify(fallback, 40);

    let candidate = base;

    for (let i = 0; i < MAX_SLUG_ATTEMPTS; i++) {
        if (!(await isSlugTaken(candidate))) {
            return candidate;
        }

        candidate = slugWithSuffix(base);
    }

    // fallback terakhir: slug acak murni
    return `undangan-${newToken(8)}`;
};

/**
 * @returns {Promise<string|null>}
 */
const firstActiveThemeId = async () => {
    const rows = await db.select({ id: themes.id })
        .from(themes)
        .where(eq(themes.isActive, true))
        .orderBy(asc(themes.sortOrder))
        .limit(1);

    return rows[0]?.id ?? null;
};

/**
 * Buat undangan draft untuk tenant baru.
 * @param {{ id: string, name: string }} user
 * @returns {Promise<any>}
 */
export const createForUser = async (user) => {
    const slug = await generateUniqueSlug({ fallback: user.name ?? 'undangan' });

    const [created] = await db.insert(invitations).values({
        id: newId('inv'),
        userId: user.id,
        themeId: await firstActiveThemeId(),
        slug,
        accessKey: newToken(config.token.accessKeyBytes),
        status: 'draft',
        data: defaultInvitationData(),
        tz: 'Asia/Jakarta',
    }).returning();

    return created;
};

/**
 * @param {string} userId
 * @returns {Promise<any|null>}
 */
export const findByUserId = async (userId) => {
    const rows = await db.select().from(invitations).where(eq(invitations.userId, userId)).limit(1);
    return rows[0] ?? null;
};

/**
 * @param {string} userId
 * @returns {Promise<any>}
 */
export const requireByUserId = async (userId) => {
    const invitation = await findByUserId(userId);

    if (!invitation) {
        throw AppError.notFound('Undangan tidak ditemukan untuk akun ini.');
    }

    return invitation;
};

/**
 * @param {string} id
 * @returns {Promise<any|null>}
 */
export const findById = async (id) => {
    const rows = await db.select().from(invitations).where(eq(invitations.id, id)).limit(1);
    return rows[0] ?? null;
};

/**
 * Ambil undangan milik user; buat otomatis jika belum ada.
 * Bersifat self-healing sehingga pendaftaran tidak perlu transaksi lintas tabel.
 * @param {{ id: string, name: string }} user
 * @returns {Promise<any>}
 */
export const ensureForUser = async (user) => {
    const existing = await findByUserId(user.id);

    if (existing) {
        return existing;
    }

    return createForUser(user);
};

/**
 * Bentuk respons API (snake_case, konsisten dengan kontrak frontend lama).
 * @param {any} invitation
 * @returns {object}
 */
export const serialize = (invitation) => ({
    id: invitation.id,
    slug: invitation.slug,
    status: invitation.status,
    access_key: invitation.accessKey,
    theme_id: invitation.themeId,
    tz: invitation.tz,
    tenor_key: invitation.tenorKey,
    is_filter: Boolean(invitation.isFilter),
    is_confetti_animation: Boolean(invitation.isConfettiAnimation),
    can_reply: Boolean(invitation.canReply),
    can_edit: Boolean(invitation.canEdit),
    can_delete: Boolean(invitation.canDelete),
    data: invitation.data ?? null,
    published_at: invitation.publishedAt ? invitation.publishedAt.toISOString() : null,
    created_at: invitation.createdAt.toISOString(),
    updated_at: invitation.updatedAt.toISOString(),
});

/**
 * Payload GET /api/user — gabungan profil user + pengaturan undangan
 * (dipakai langsung oleh dashboard.html yang sudah ada).
 * @param {any} user
 * @param {any} invitation
 * @returns {object}
 */
export const serializeUserProfile = (user, invitation) => ({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    is_verified: Boolean(user.emailVerifiedAt),
    access_key: invitation?.accessKey ?? null,
    slug: invitation?.slug ?? null,
    theme_id: invitation?.themeId ?? null,
    status: invitation?.status ?? null,
    tz: invitation?.tz ?? 'Asia/Jakarta',
    tenor_key: invitation?.tenorKey ?? null,
    is_filter: Boolean(invitation?.isFilter),
    is_confetti_animation: Boolean(invitation?.isConfettiAnimation),
    can_reply: Boolean(invitation?.canReply),
    can_edit: Boolean(invitation?.canEdit),
    can_delete: Boolean(invitation?.canDelete),
});

/**
 * @param {any} invitation
 * @param {{ theme_id?: string|null, tz?: string, data?: object }} payload
 * @returns {Promise<any>}
 */
export const updateContent = async (invitation, payload) => {
    const patch = {};

    if (payload.theme_id !== undefined) {
        if (payload.theme_id !== null) {
            const themeRows = await db.select({ id: themes.id })
                .from(themes)
                .where(and(eq(themes.id, payload.theme_id), eq(themes.isActive, true)))
                .limit(1);

            if (themeRows.length === 0) {
                throw AppError.unprocessable('Tema tidak tersedia.', { theme_id: 'Tema tidak ditemukan atau nonaktif.' });
            }
        }

        patch.themeId = payload.theme_id;
    }

    if (payload.tz !== undefined) {
        patch.tz = payload.tz;
    }

    if (payload.data !== undefined) {
        // Deep merge: penyimpanan sebagian (mis. hanya satu section) tidak
        // menghapus field bersarang lainnya.
        patch.data = deepMerge(invitation.data ?? {}, payload.data);
    }

    if (Object.keys(patch).length === 0) {
        return invitation;
    }

    const [updated] = await db.update(invitations)
        .set(patch)
        .where(eq(invitations.id, invitation.id))
        .returning();

    return updated;
};

/**
 * @param {any} invitation
 * @param {string} slug
 * @returns {Promise<any>}
 */
export const updateSlug = async (invitation, slug) => {
    if (await isSlugTaken(slug, invitation.id)) {
        throw AppError.conflict('Slug sudah dipakai undangan lain.');
    }

    const [updated] = await db.update(invitations)
        .set({ slug })
        .where(eq(invitations.id, invitation.id))
        .returning();

    return updated;
};

/**
 * @param {any} invitation
 * @returns {Promise<any>}
 */
export const regenerateAccessKey = async (invitation) => {
    const [updated] = await db.update(invitations)
        .set({ accessKey: newToken(config.token.accessKeyBytes) })
        .where(eq(invitations.id, invitation.id))
        .returning();

    return updated;
};

/**
 * Pemetaan kunci PATCH /api/user -> kolom invitations.
 */
const SETTING_MAP = Object.freeze({
    filter: 'isFilter',
    confetti_animation: 'isConfettiAnimation',
    can_reply: 'canReply',
    can_edit: 'canEdit',
    can_delete: 'canDelete',
    tenor_key: 'tenorKey',
    tz: 'tz',
});

/**
 * @param {any} invitation
 * @param {Record<string, any>} body
 * @returns {Promise<any>}
 */
export const updateSettings = async (invitation, body) => {
    const patch = {};

    for (const [apiKey, column] of Object.entries(SETTING_MAP)) {
        if (body[apiKey] !== undefined) {
            patch[column] = body[apiKey];
        }
    }

    if (Object.keys(patch).length === 0) {
        return invitation;
    }

    const [updated] = await db.update(invitations)
        .set(patch)
        .where(eq(invitations.id, invitation.id))
        .returning();

    return updated;
};

/**
 * @param {string} slug
 * @returns {Promise<any|null>}
 */
export const findBySlug = async (slug) => {
    const rows = await db.select().from(invitations).where(eq(invitations.slug, slug)).limit(1);
    return rows[0] ?? null;
};

/**
 * Payload publik untuk halaman undangan tamu.
 * Tidak memuat data sensitif (email pemilik, riwayat order, dsb).
 * @param {any} invitation
 * @param {any|null} theme
 * @returns {object}
 */
export const serializePublic = (invitation, theme) => ({
    slug: invitation.slug,
    status: invitation.status,
    published_at: invitation.publishedAt ? invitation.publishedAt.toISOString() : null,
    access_key: invitation.accessKey,
    tz: invitation.tz,
    is_confetti_animation: Boolean(invitation.isConfettiAnimation),
    can_reply: Boolean(invitation.canReply),
    can_edit: Boolean(invitation.canEdit),
    can_delete: Boolean(invitation.canDelete),
    theme: theme
        ? {
            id: theme.id,
            slug: theme.slug,
            name: theme.name,
            css_file: theme.cssFile,
        }
        : null,
    data: invitation.data ?? {},
});
