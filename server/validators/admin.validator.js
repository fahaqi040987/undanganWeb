import { z } from 'zod';

const slug = z.string()
    .trim()
    .min(3, { message: 'Slug minimal 3 karakter.' })
    .max(48, { message: 'Slug maksimal 48 karakter.' })
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'Slug hanya huruf kecil, angka, dan tanda hubung.' });

const sortOrder = z.coerce.number().int().min(0).max(9999).optional();
const active = z.coerce.boolean().optional();

export const createThemeSchema = z.object({
    slug,
    name: z.string().trim().min(2, { message: 'Nama tema minimal 2 karakter.' }).max(60),
    description: z.string().trim().max(300).nullable().optional(),
    css_file: z.string().trim().max(200).optional(),
    thumbnail: z.string().trim().max(200).nullable().optional(),
    tokens: z.record(z.string(), z.unknown()).optional(),
    is_premium: z.coerce.boolean().optional(),
    is_active: active,
    sort_order: sortOrder,
});

export const updateThemeSchema = createThemeSchema.partial();

export const createPlanSchema = z.object({
    code: slug.max(32),
    name: z.string().trim().min(2, { message: 'Nama paket minimal 2 karakter.' }).max(60),
    description: z.string().trim().max(300).nullable().optional(),
    duration_days: z.coerce.number().int().min(1, { message: 'Durasi minimal 1 hari.' }).max(3650),
    price: z.coerce.number().int().min(0, { message: 'Harga tidak boleh negatif.' }).max(1000000000),
    currency: z.string().trim().length(3).optional(),
    is_active: active,
    sort_order: sortOrder,
});

export const updatePlanSchema = createPlanSchema.partial();

export const createAccountSchema = z.object({
    method: z.enum(['bank', 'qris']),
    label: z.string().trim().min(2, { message: 'Label minimal 2 karakter.' }).max(60),
    bank_name: z.string().trim().max(60).nullable().optional(),
    account_number: z.string().trim().max(40).nullable().optional(),
    account_name: z.string().trim().max(80).nullable().optional(),
    qris_image: z.string().trim().max(300).nullable().optional(),
    instructions: z.string().trim().max(300).nullable().optional(),
    is_active: active,
    sort_order: sortOrder,
});

export const updateAccountSchema = createAccountSchema.partial();

/**
 * Aktivasi / perpanjangan langganan manual oleh admin.
 * Salah satu dari `plan_id` atau `duration_days` wajib diisi.
 */
export const grantSubscriptionSchema = z.object({
    plan_id: z.string().trim().max(64).nullable().optional(),
    duration_days: z.coerce.number().int().min(1, { message: 'Durasi minimal 1 hari.' }).max(3650, { message: 'Durasi maksimal 3650 hari.' }).nullable().optional(),
    note: z.string().trim().max(300).nullable().optional(),
}).refine(
    (body) => Boolean(body.plan_id) || Boolean(body.duration_days),
    { message: 'Pilih paket atau isi durasi manual.' },
);
