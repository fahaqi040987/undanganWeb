import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';

/**
 * @param {{ windowMs: number, limit: number, message: string }} opt
 * @returns {import('express').RequestHandler}
 */
const build = ({ windowMs, limit, message }) => rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.isTest,
    handler: (req, res) => {
        res.status(429).json({ error: [message] });
    },
});

/** Pembatas global. */
export const globalLimiter = build({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    message: 'Terlalu banyak permintaan. Coba lagi nanti.',
});

/** Pembatas endpoint autentikasi (anti brute force). */
export const authLimiter = build({
    windowMs: 60 * 1000,
    limit: 10,
    message: 'Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi.',
});

/** Pembatas pembuatan order. */
export const orderLimiter = build({
    windowMs: 60 * 1000,
    limit: 5,
    message: 'Terlalu banyak permintaan order. Tunggu sebentar.',
});

/** Pembatas pengiriman komentar (tamu). */
export const guestLimiter = build({
    windowMs: 60 * 1000,
    limit: 20,
    message: 'Terlalu banyak permintaan. Tunggu sebentar.',
});
