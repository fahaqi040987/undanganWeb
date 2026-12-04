import { z } from 'zod';

const presence = z.union([z.boolean(), z.null()]).optional();

export const createCommentSchema = z.object({
    id: z.string().trim().max(64).nullable().optional(),
    name: z.string().trim().min(2, { message: 'Nama minimal 2 karakter.' }).max(50),
    presence: z.boolean().optional(),
    comment: z.string().max(1000).nullable().optional(),
    gif_id: z.string().trim().max(300).nullable().optional(),
});

export const updateCommentSchema = z.object({
    presence,
    comment: z.string().max(1000).nullable().optional(),
    gif_id: z.string().trim().max(300).nullable().optional(),
});
