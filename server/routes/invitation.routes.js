import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import { updateInvitationSchema, updateSlugSchema } from '../validators/invitation.validator.js';
import * as invitationService from '../services/invitation.service.js';

export const invitationRouter = Router();

/**
 * GET /api/invitation — undangan milik tenant yang sedang login.
 */
invitationRouter.get('/invitation', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    res.json({ data: invitationService.serialize(invitation) });
});

/**
 * PUT /api/invitation — perbarui konten, tema, timezone.
 */
invitationRouter.put('/invitation', requireAuth, validate(updateInvitationSchema), async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);
    const updated = await invitationService.updateContent(invitation, validated(req));

    res.json({ status: true, data: invitationService.serialize(updated) });
});

/**
 * PUT /api/invitation/slug — ubah slug publik.
 */
invitationRouter.put('/invitation/slug', requireAuth, validate(updateSlugSchema), async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);
    const updated = await invitationService.updateSlug(invitation, validated(req).slug);

    res.json({ status: true, data: invitationService.serialize(updated) });
});
