import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { users } from '../db/schema.js';
import { AppError } from '../lib/error.js';
import { newId, newToken } from '../lib/ids.js';
import { signToken } from '../lib/jwt.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { sendVerificationEmail, sendResetEmail } from '../lib/mail.js';
import { config } from '../config.js';
import * as invitationService from './invitation.service.js';

/**
 * Hash dummy untuk menyamakan waktu respons saat email tidak ditemukan
 * (mencegah user enumeration lewat timing).
 * @type {string|null}
 */
let dummyHash = null;

/** @returns {Promise<string>} */
const getDummyHash = async () => {
    dummyHash ??= await hashPassword('dummy-password-untuk-timing');
    return dummyHash;
};

/**
 * @param {string} email
 * @returns {Promise<any|null>}
 */
export const findByEmail = async (email) => {
    const rows = await db.select().from(users).where(eq(users.email, String(email).toLowerCase())).limit(1);
    return rows[0] ?? null;
};

/**
 * @param {string} id
 * @returns {Promise<any|null>}
 */
export const findById = async (id) => {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
};

/**
 * Data user yang aman dikirim ke klien.
 * @param {any} user
 * @param {any} [invitation]
 * @returns {object}
 */
export const sanitize = (user, invitation = null) => ({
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
    created_at: user.createdAt.toISOString(),
});

/**
 * @param {{ name: string, email: string, password: string }} input
 * @returns {Promise<{ user: object, mail: { delivered: boolean, dev: boolean } }>}
 */
export const register = async ({ name, email, password }) => {
    const existing = await findByEmail(email);

    if (existing) {
        throw AppError.conflict('Email sudah terdaftar. Silakan masuk atau reset password.');
    }

    const verificationToken = newToken(32);
    const passwordHash = await hashPassword(password);

    const [created] = await db.insert(users).values({
        id: newId('usr'),
        email: String(email).toLowerCase(),
        passwordHash,
        name,
        role: 'tenant',
        verificationToken,
        verificationExpiresAt: new Date(Date.now() + (config.token.emailVerifyHours * 60 * 60 * 1000)),
    }).returning();

    // Buat undangan draft sekarang agar respons sudah memuat slug & access key.
    const invitation = await invitationService.ensureForUser(created);

    const mail = await sendVerificationEmail({ to: created.email, name: created.name, token: verificationToken });

    return { user: sanitize(created, invitation), mail };
};

/**
 * @param {string} token
 * @returns {Promise<{ user: object }>}
 */
export const verifyEmail = async (token) => {
    const rows = await db.select().from(users).where(eq(users.verificationToken, token)).limit(1);
    const user = rows[0];

    if (!user) {
        throw AppError.badRequest('Token verifikasi tidak valid atau sudah dipakai.');
    }

    if (user.verificationExpiresAt && user.verificationExpiresAt.getTime() < Date.now()) {
        throw AppError.badRequest('Token verifikasi sudah kedaluwarsa. Minta tautan baru.');
    }

    const [updated] = await db.update(users).set({
        emailVerifiedAt: new Date(),
        verificationToken: null,
        verificationExpiresAt: null,
    }).where(eq(users.id, user.id)).returning();

    return { user: sanitize(updated) };
};

/**
 * @param {string} email
 * @returns {Promise<{ sent: boolean }>}
 */
export const resendVerification = async (email) => {
    const user = await findByEmail(email);

    if (!user || user.emailVerifiedAt) {
        return { sent: false };
    }

    const verificationToken = newToken(32);

    await db.update(users).set({
        verificationToken,
        verificationExpiresAt: new Date(Date.now() + (config.token.emailVerifyHours * 60 * 60 * 1000)),
    }).where(eq(users.id, user.id));

    await sendVerificationEmail({ to: user.email, name: user.name, token: verificationToken });

    return { sent: true };
};

/**
 * @param {{ email: string, password: string }} input
 * @returns {Promise<{ token: string, user: object }>}
 */
export const login = async ({ email, password }) => {
    const user = await findByEmail(email);

    if (!user) {
        // tetap jalankan bcrypt agar waktu respons serupa
        await verifyPassword(password, await getDummyHash());
        throw AppError.unauthorized('Email atau password salah.');
    }

    const passwordOk = await verifyPassword(password, user.passwordHash);

    if (!passwordOk) {
        throw AppError.unauthorized('Email atau password salah.');
    }

    if (!user.isActive) {
        throw AppError.forbidden('Akun ini sedang dinonaktifkan.');
    }

    if (!user.emailVerifiedAt) {
        throw new AppError(403, 'Email belum diverifikasi. Silakan cek kotak masuk Anda.', {
            code: 'EMAIL_NOT_VERIFIED',
        });
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

    return {
        token: signToken({ sub: user.id, role: user.role }),
        user: sanitize(user),
    };
};

/**
 * Selalu mengembalikan respons generik agar keberadaan email tidak terbocorkan.
 * @param {string} email
 * @returns {Promise<{ sent: boolean }>}
 */
export const forgotPassword = async (email) => {
    const user = await findByEmail(email);

    if (!user || !user.isActive) {
        return { sent: true };
    }

    const resetToken = newToken(32);

    await db.update(users).set({
        resetToken,
        resetExpiresAt: new Date(Date.now() + (config.token.resetPasswordHours * 60 * 60 * 1000)),
    }).where(eq(users.id, user.id));

    await sendResetEmail({ to: user.email, name: user.name, token: resetToken });

    return { sent: true };
};

/**
 * @param {{ token: string, password: string }} input
 * @returns {Promise<{ status: boolean }>}
 */
export const resetPassword = async ({ token, password }) => {
    const rows = await db.select().from(users).where(eq(users.resetToken, token)).limit(1);
    const user = rows[0];

    if (!user) {
        throw AppError.badRequest('Token reset tidak valid atau sudah dipakai.');
    }

    if (!user.resetExpiresAt || user.resetExpiresAt.getTime() < Date.now()) {
        throw AppError.badRequest('Token reset sudah kedaluwarsa. Minta tautan baru.');
    }

    await db.update(users).set({
        passwordHash: await hashPassword(password),
        resetToken: null,
        resetExpiresAt: null,
    }).where(eq(users.id, user.id));

    return { status: true };
};

/**
 * @param {any} user
 * @param {string} oldPassword
 * @param {string} newPassword
 * @returns {Promise<{ status: boolean }>}
 */
export const changePassword = async (user, oldPassword, newPassword) => {
    const ok = await verifyPassword(oldPassword, user.passwordHash);

    if (!ok) {
        throw AppError.badRequest('Password lama tidak sesuai.');
    }

    await db.update(users).set({
        passwordHash: await hashPassword(newPassword),
    }).where(eq(users.id, user.id));

    return { status: true };
};

/**
 * @param {any} user
 * @param {{ name?: string }} patch
 * @returns {Promise<any>}
 */
export const updateProfile = async (user, patch) => {
    if (patch.name === undefined) {
        return user;
    }

    const [updated] = await db.update(users)
        .set({ name: patch.name })
        .where(eq(users.id, user.id))
        .returning();

    return updated;
};
