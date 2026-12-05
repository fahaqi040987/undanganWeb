import { Router } from 'express';
import * as themeService from '../services/theme.service.js';

export const themeRouter = Router();

/**
 * GET /api/themes — katalog tema aktif (publik).
 */
themeRouter.get('/themes', async (req, res) => {
    const lists = await themeService.listActive();

    res.json({ data: lists });
});
