import { z } from 'zod';

export const reorderSchema = z.object({
    ids: z.array(z.string().trim().min(1).max(64)).max(100, { message: 'Terlalu banyak item.' }),
});
