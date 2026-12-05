import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { uploadMedia } from '../middleware/upload.js';
import { validate, validated } from '../middleware/validate.js';
import { reorderSchema } from '../validators/media.validator.js';
import { AppError } from '../lib/error.js';
import { ruleFor } from '../lib/media-kinds.js';
import * as mediaService from '../services/media.service.js';
import * as invitationService from '../services/invitation.service.js';

export const mediaRouter = Router();

/**
 * Siapkan undangan pemilik dan pastikan jenis media ini boleh diunggah.
 *
 * Dijalankan SEBELUM multer sehingga penolakan (langganan habis / kuota
 * penuh) tidak menulis berkas apa pun ke disk.
 *
 * @type {import('express').RequestHandler}
 */
const precheckMedia = async (req, res, next) => {
    const kind = String(req.params.kind ?? '');

    if (!ruleFor(kind)) {
        return next(AppError.notFound('Jenis media tidak dikenal.'));
    }

    const invitation = await invitationService.ensureForUser(req.user);
    await mediaService.assertUploadable({ invitation, kind });

    req.invitation = invitation;

    return next();
};

/* ------------------------------------------------------------------ *
 * Daftar media + kuota
 * ------------------------------------------------------------------ */

/**
 * GET /api/media — sumber otoritatif untuk grid & indikator kuota dashboard.
 */
mediaRouter.get('/media', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    res.json({ data: await mediaService.listWithUsage(invitation.id) });
});

/* ------------------------------------------------------------------ *
 * Unggah media undangan
 * ------------------------------------------------------------------ */

/**
 * POST /api/media/:kind — unggah satu berkas (field "file").
 * kind: groom_photo | bride_photo | qris | music | video | gallery
 */
mediaRouter.post('/media/:kind', requireAuth, precheckMedia, uploadMedia, async (req, res) => {
    const kind = String(req.params.kind);

    if (!req.file) {
        throw AppError.badRequest('Berkas wajib dipilih.');
    }

    try {
        const created = await mediaService.create({
            invitation: req.invitation,
            kind,
            file: req.file,
        });

        res.status(201).json({
            status: true,
            data: {
                ...mediaService.serialize(created),
                usage: await mediaService.usage(req.invitation.id),
            },
        });
    } catch (err) {
        // Jangan tinggalkan berkas yatim bila penyimpanan baris gagal.
        mediaService.discardUploadedFile(req.file.filename);
        throw err;
    }
});

/**
 * PUT /api/media/order — simpan urutan galeri.
 */
mediaRouter.put('/media/order', requireAuth, validate(reorderSchema), async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    await mediaService.reorder({ invitation, ids: validated(req).ids });

    res.json({
        status: true,
        data: await mediaService.usage(invitation.id),
    });
});

/**
 * DELETE /api/media/:id — hapus berkas + baris + bersihkan data undangan.
 */
mediaRouter.delete('/media/:id', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    await mediaService.remove({ invitation, id: String(req.params.id) });

    res.json({
        status: true,
        data: await mediaService.usage(invitation.id),
    });
});
