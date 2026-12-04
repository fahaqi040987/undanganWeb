import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import { orderLimiter } from '../middleware/ratelimit.js';
import { uploadProof, proofPath } from '../middleware/upload.js';
import { AppError } from '../lib/error.js';
import * as orderService from '../services/order.service.js';
import * as invitationService from '../services/invitation.service.js';
import * as subscriptionService from '../services/subscription.service.js';

const createOrderSchema = z.object({
    plan_id: z.string().trim().min(1, { message: 'Paket wajib dipilih.' }).max(64),
    payment_account_id: z.string().trim().max(64).nullable().optional(),
});

const verifyOrderSchema = z.object({
    action: z.enum(['approve', 'reject']),
    note: z.string().trim().max(500).nullable().optional(),
});

export const orderRouter = Router();

/** Rantai middleware super admin. */
const adminOnly = [requireAuth, requireRole('super_admin')];

/* ------------------------------------------------------------------ *
 * Penyewa
 * ------------------------------------------------------------------ */

/**
 * POST /api/orders — buat pesanan sewa.
 */
orderRouter.post('/orders', requireAuth, orderLimiter, validate(createOrderSchema), async (req, res) => {
    const body = validated(req);
    const invitation = await invitationService.ensureForUser(req.user);
    const order = await orderService.create({
        invitation,
        planId: body.plan_id,
        paymentAccountId: body.payment_account_id ?? null,
    });

    res.status(201).json({ data: orderService.serialize(order) });
});

/**
 * GET /api/orders — riwayat pesanan milik penyewa.
 */
orderRouter.get('/orders', requireAuth, async (req, res) => {
    res.json({ data: await orderService.listForUser(req.user.id) });
});

/**
 * POST /api/orders/:id/proof — unggah bukti pembayaran.
 */
orderRouter.post('/orders/:id/proof', requireAuth, uploadProof, async (req, res) => {
    const order = await orderService.findById(String(req.params.id));

    if (!order || order.userId !== req.user.id) {
        throw AppError.notFound('Order tidak ditemukan.');
    }

    if (!req.file) {
        throw AppError.badRequest('Berkas bukti pembayaran wajib diunggah.');
    }

    const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 500) : null;
    const updated = await orderService.attachProof(order, req.file.filename, note);

    res.json({
        status: true,
        data: orderService.serialize(updated),
        message: 'Bukti pembayaran terkirim. Menunggu verifikasi admin.',
    });
});

/**
 * GET /api/orders/:id/proof — lihat bukti (pemilik atau admin).
 */
orderRouter.get('/orders/:id/proof', requireAuth, async (req, res) => {
    const order = await orderService.findById(String(req.params.id));

    if (!order) {
        throw AppError.notFound('Order tidak ditemukan.');
    }

    const isOwner = order.userId === req.user.id;
    const isAdmin = req.user.role === 'super_admin';

    if (!isOwner && !isAdmin) {
        throw AppError.forbidden();
    }

    if (!order.proofFile) {
        throw AppError.notFound('Belum ada bukti pembayaran.');
    }

    const filePath = proofPath(order.proofFile);

    if (!fs.existsSync(filePath)) {
        throw AppError.notFound('Berkas bukti tidak ditemukan di server.');
    }

    return res.sendFile(filePath);
});

/**
 * GET /api/subscription — status masa aktif undangan.
 */
orderRouter.get('/subscription', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    res.json({
        data: {
            ...await subscriptionService.summaryFor(invitation),
            invitation_status: invitation.status,
        },
    });
});

/* ------------------------------------------------------------------ *
 * Super admin
 * ------------------------------------------------------------------ */

/**
 * GET /api/admin/orders?status=...
 */
orderRouter.get('/admin/orders', adminOnly, async (req, res) => {
    const status = String(req.query.status ?? '').trim() || null;

    res.json({ data: await orderService.listForAdmin(status) });
});

/**
 * POST /api/admin/orders/:id/verify
 */
orderRouter.post('/admin/orders/:id/verify', adminOnly, validate(verifyOrderSchema), async (req, res) => {
    const body = validated(req);
    const order = await orderService.findById(String(req.params.id));

    if (!order) {
        throw AppError.notFound('Order tidak ditemukan.');
    }

    const result = await orderService.verify({
        order,
        admin: req.user,
        action: body.action,
        note: body.note ?? null,
        ip: req.ip ?? null,
    });

    res.json({ status: true, data: result.order, subscription: result.subscription });
});

/**
 * GET /api/admin/subscriptions/expire — jalankan pengecekan kedaluwarsa manual.
 */
orderRouter.post('/admin/subscriptions/expire', adminOnly, async (req, res) => {
    res.json({ status: true, data: await subscriptionService.expireOverdue() });
});
