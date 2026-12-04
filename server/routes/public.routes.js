import { Router } from 'express';
import { AppError } from '../lib/error.js';
import * as invitationService from '../services/invitation.service.js';
import * as themeService from '../services/theme.service.js';

export const publicRouter = Router();

/**
 * GET /api/public/invitation/:slug
 * Data undangan untuk halaman tamu (tanpa autentikasi).
 */
publicRouter.get('/public/invitation/:slug', async (req, res) => {
    const invitation = await invitationService.findBySlug(String(req.params.slug));

    if (!invitation) {
        throw AppError.notFound('Undangan tidak ditemukan.');
    }

    const theme = invitation.themeId ? await themeService.findById(invitation.themeId) : null;

    res.json({ data: invitationService.serializePublic(invitation, theme) });
});

/**
 * GET /api/public/theme/:slug
 * Detail satu tema (dipakai pratinjau).
 */
publicRouter.get('/public/theme/:slug', async (req, res) => {
    const theme = await themeService.findBySlug(String(req.params.slug));

    if (!theme || !theme.isActive) {
        throw AppError.notFound('Tema tidak ditemukan.');
    }

    res.json({ data: themeService.serialize(theme) });
});
