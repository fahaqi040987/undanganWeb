import { z } from 'zod';

const email = z.email({ message: 'Format email tidak valid.' })
    .max(254, { message: 'Email terlalu panjang.' })
    .transform((v) => v.trim().toLowerCase());

const name = z.string()
    .trim()
    .min(2, { message: 'Nama minimal 2 karakter.' })
    .max(50, { message: 'Nama maksimal 50 karakter.' });

const password = z.string()
    .min(8, { message: 'Password minimal 8 karakter.' })
    .max(72, { message: 'Password maksimal 72 karakter.' });

export const registerSchema = z.object({ name, email, password });

export const loginSchema = z.object({
    email,
    password: z.string().min(1, { message: 'Password wajib diisi.' }).max(72),
});

export const verifySchema = z.object({
    token: z.string().min(16, { message: 'Token verifikasi tidak valid.' }).max(128),
});

export const forgotSchema = z.object({ email });

export const resetSchema = z.object({
    token: z.string().min(16, { message: 'Token reset tidak valid.' }).max(128),
    password,
});

/**
 * Body PATCH /api/user.
 * Kunci mengikuti kontrak frontend lama (dashboard.html), nilai dipetakan
 * ke kolom invitations di service.
 */
export const updateUserSchema = z.object({
    name: name.optional(),
    tz: z.string().trim().min(1).max(64).optional(),
    tenor_key: z.string().trim().max(128).nullable().optional(),
    filter: z.boolean().optional(),
    confetti_animation: z.boolean().optional(),
    can_reply: z.boolean().optional(),
    can_edit: z.boolean().optional(),
    can_delete: z.boolean().optional(),
    old_password: z.string().min(1).max(72).optional(),
    new_password: password.optional(),
}).refine(
    (body) => {
        const wantsPassword = body.old_password !== undefined || body.new_password !== undefined;
        return !wantsPassword || (body.old_password !== undefined && body.new_password !== undefined);
    },
    { message: 'old_password dan new_password harus dikirim bersamaan.' },
);
