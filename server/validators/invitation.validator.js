import { z } from 'zod';

/**
 * PUT /api/invitation — memperbarui konten undangan & preferensi tampilan.
 * `data` dibiarkan longgar (objek bebas) karena strukturnya
 * dikelola oleh renderer di sisi frontend.
 */
export const updateInvitationSchema = z.object({
    theme_id: z.string().trim().max(64).nullable().optional(),
    tz: z.string().trim().min(1).max(64).optional(),
    data: z.record(z.string(), z.unknown()).optional(),
});

/**
 * PUT /api/invitation/slug — mengubah slug publik.
 */
export const updateSlugSchema = z.object({
    slug: z.string()
        .trim()
        .min(3, { message: 'Slug minimal 3 karakter.' })
        .max(48, { message: 'Slug maksimal 48 karakter.' })
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
            message: 'Slug hanya boleh huruf kecil, angka, dan tanda hubung.',
        }),
});
