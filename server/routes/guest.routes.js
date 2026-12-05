import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { resolveGuestInvitation, visitorKey, buildGuestConfig } from '../middleware/guest.js';
import { guestLimiter } from '../middleware/ratelimit.js';
import { validate, validated } from '../middleware/validate.js';
import { createCommentSchema, updateCommentSchema } from '../validators/guest.validator.js';
import * as commentService from '../services/comment.service.js';
import * as invitationService from '../services/invitation.service.js';

export const guestRouter = Router();

/* ------------------------------------------------------------------ *
 * Konfigurasi undangan (js/common/session.js)
 * ------------------------------------------------------------------ */

guestRouter.get('/v2/config', resolveGuestInvitation, async (req, res) => {
    res.json({ data: await buildGuestConfig(req.invitation) });
});

/* ------------------------------------------------------------------ *
 * Komentar / ucapan & doa
 * ------------------------------------------------------------------ */

guestRouter.get('/v2/comment', resolveGuestInvitation, async (req, res) => {
    const per = Number(req.query.per ?? 10);
    const next = Number(req.query.next ?? 0);

    res.json({ data: await commentService.list(req.invitation.id, { per, next }) });
});

guestRouter.post('/comment', guestLimiter, resolveGuestInvitation, validate(createCommentSchema), async (req, res) => {
    const body = validated(req);

    const created = await commentService.create(
        req.invitation.id,
        {
            name: body.name,
            presence: Boolean(body.presence),
            comment: body.comment ?? null,
            gifId: body.gif_id ?? null,
            parentId: body.id ?? null,
        },
        {
            ip: req.ip ?? null,
            userAgent: req.get('user-agent') ?? null,
            isAdmin: Boolean(req.user),
        },
    );

    res.status(201).json({ data: created });
});

guestRouter.put('/comment/:own', guestLimiter, resolveGuestInvitation, validate(updateCommentSchema), async (req, res) => {
    const body = validated(req);

    const result = await commentService.updateByOwn(String(req.params.own), {
        presence: body.presence ?? null,
        comment: body.comment ?? null,
        gifId: body.gif_id ?? null,
    });

    // dto.statusResponse membaca res.data.status
    res.json({ data: result });
});

guestRouter.delete('/comment/:own', guestLimiter, resolveGuestInvitation, async (req, res) => {
    const result = await commentService.removeByOwn(String(req.params.own));

    res.json({ data: result });
});

/* ------------------------------------------------------------------ *
 * Like (tap-tap)
 * ------------------------------------------------------------------ */

guestRouter.post('/comment/:id', guestLimiter, resolveGuestInvitation, async (req, res) => {
    const created = await commentService.like(
        String(req.params.id),
        visitorKey(req),
        req.ip ?? null,
    );

    res.status(201).json({ data: created });
});

guestRouter.patch('/comment/:id', guestLimiter, resolveGuestInvitation, async (req, res) => {
    const result = await commentService.unlike(String(req.params.id));

    res.json({ data: result });
});

/* ------------------------------------------------------------------ *
 * Statistik & ekspor (pemilik undangan)
 * ------------------------------------------------------------------ */

guestRouter.get('/stats', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    res.json({ data: await commentService.stats(invitation.id) });
});

/**
 * @param {unknown} value
 * @returns {string}
 */
const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

guestRouter.get('/download', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);
    const rows = await commentService.exportRows(invitation.id);

    const header = ['nama', 'kehadiran', 'ucapan', 'suka', 'perangkat', 'ip', 'waktu'];
    const lines = [
        header.map(csvCell).join(','),
        ...rows.map((row) => header.map((key) => csvCell(row[key])).join(',')),
    ];

    // BOM agar Excel membaca UTF-8 dengan benar.
    const csv = `\uFEFF${lines.join('\r\n')}`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ucapan-${invitation.slug}.csv"`);
    res.send(csv);
});
