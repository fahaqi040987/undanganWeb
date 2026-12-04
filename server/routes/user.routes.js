import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import { updateUserSchema } from '../validators/auth.validator.js';
import * as authService from '../services/auth.service.js';
import * as invitationService from '../services/invitation.service.js';

export const userRouter = Router();

/**
 * GET /api/user
 * Kontrak legacy: dashboard.html membaca access_key, tz, tenor_key,
 * is_filter, is_confetti_animation, can_reply, can_edit, can_delete.
 */
userRouter.get('/user', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    res.json({ data: invitationService.serializeUserProfile(req.user, invitation) });
});

/**
 * PATCH /api/user
 * Menangani profil, password, timezone, dan toggle moderasi komentar.
 */
userRouter.patch('/user', requireAuth, validate(updateUserSchema), async (req, res) => {
    const body = validated(req);

    if (body.old_password && body.new_password) {
        await authService.changePassword(req.user, body.old_password, body.new_password);
    }

    if (body.name !== undefined) {
        req.user = await authService.updateProfile(req.user, { name: body.name });
    }

    const invitation = await invitationService.ensureForUser(req.user);
    const updatedInvitation = await invitationService.updateSettings(invitation, body);

    // `status` diletakkan di dalam `data` karena frontend lama membaca
    // hasilnya lewat dto.statusResponse(res.data).
    res.json({
        data: {
            status: true,
            ...invitationService.serializeUserProfile(req.user, updatedInvitation),
        },
    });
});

/**
 * PUT /api/key — regenerasi access key undangan.
 * Kontrak legacy: dto.statusResponse membaca res.data.status.
 */
userRouter.put('/key', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);
    const updated = await invitationService.regenerateAccessKey(invitation);

    res.json({ data: { status: true, access_key: updated.accessKey } });
});
