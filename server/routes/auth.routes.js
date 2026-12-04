import { Router } from 'express';
import { validate, validated } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/ratelimit.js';
import {
    loginSchema,
    registerSchema,
    verifySchema,
    forgotSchema,
    resetSchema,
} from '../validators/auth.validator.js';
import * as authService from '../services/auth.service.js';
import * as invitationService from '../services/invitation.service.js';
import { config } from '../config.js';

export const authRouter = Router();

/**
 * POST /api/auth/register
 * Daftar akun penyewa baru + kirim email verifikasi.
 */
authRouter.post('/auth/register', authLimiter, validate(registerSchema), async (req, res) => {
    const body = validated(req);
    const { user, mail } = await authService.register(body);

    res.status(201).json({
        data: user,
        verification: {
            sent: mail.delivered,
            dev_console: mail.dev,
        },
        message: mail.dev
            ? 'Akun dibuat. SMTP belum dikonfigurasi, tautan verifikasi dicetak di console server.'
            : 'Akun dibuat. Silakan cek email untuk verifikasi.',
    });
});

/**
 * GET /api/auth/verify?token=...
 */
authRouter.get('/auth/verify', validate(verifySchema, 'query'), async (req, res) => {
    const { token } = validated(req, 'query');
    const { user } = await authService.verifyEmail(token);

    res.json({ data: user, status: true, message: 'Email berhasil diverifikasi. Silakan masuk.' });
});

/**
 * POST /api/auth/resend — kirim ulang tautan verifikasi.
 */
authRouter.post('/auth/resend', authLimiter, validate(forgotSchema), async (req, res) => {
    const { email } = validated(req);
    await authService.resendVerification(email);

    res.json({
        status: true,
        message: 'Jika email terdaftar dan belum diverifikasi, tautan baru telah dikirim.',
    });
});

/**
 * POST /api/auth/login
 * Alias baru dari POST /api/session.
 */
authRouter.post('/auth/login', authLimiter, validate(loginSchema), async (req, res) => {
    const { token, user } = await authService.login(validated(req));

    res.json({ data: { token, user } });
});

/**
 * GET /api/auth/me
 */
authRouter.get('/auth/me', requireAuth, async (req, res) => {
    const invitation = await invitationService.ensureForUser(req.user);

    res.json({ data: authService.sanitize(req.user, invitation) });
});

/**
 * POST /api/auth/forgot
 */
authRouter.post('/auth/forgot', authLimiter, validate(forgotSchema), async (req, res) => {
    const { email } = validated(req);
    await authService.forgotPassword(email);

    res.json({
        status: true,
        message: 'Jika email terdaftar, tautan reset password telah dikirim.',
    });
});

/**
 * POST /api/auth/reset
 */
authRouter.post('/auth/reset', authLimiter, validate(resetSchema), async (req, res) => {
    await authService.resetPassword(validated(req));

    res.json({ status: true, message: 'Password berhasil diperbarui. Silakan masuk.' });
});

/* ------------------------------------------------------------------ *
 * Endpoint legacy — dipakai langsung oleh svc/frontend lama.
 * ------------------------------------------------------------------ */

/**
 * POST /api/session  →  { data: { token } }
 * Kontrak ini dipakai js/common/session.js yang membaca res.data.token
 * lewat dto.tokenResponse.
 */
authRouter.post('/session', authLimiter, validate(loginSchema), async (req, res) => {
    const { token } = await authService.login(validated(req));
    res.json({ data: { token } });
});

/**
 * Info mode autentikasi (membantu frontend menampilkan petunjuk dev).
 */
authRouter.get('/auth/mode', (req, res) => {
    res.json({
        data: {
            smtp: config.smtp.enabled,
            env: config.env,
            email_verification: true,
        },
    });
});
