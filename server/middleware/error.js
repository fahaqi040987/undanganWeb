import { randomUUID } from 'node:crypto';
import { AppError } from '../lib/error.js';

/**
 * 404 handler — dipasang setelah semua route.
 * @type {import('express').RequestHandler}
 */
export const notFoundHandler = (req, res) => {
    res.status(404).json({
        error: [`Endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`],
    });
};

/**
 * Error handler terpusat.
 * @type {import('express').ErrorRequestHandler}
 */
export const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    // Body JSON rusak
    if (err?.type === 'entity.parse.failed') {
        return res.status(400).json({ error: ['Body JSON tidak valid.'] });
    }

    // Payload terlalu besar
    if (err?.type === 'entity.too.large') {
        return res.status(413).json({ error: ['Ukuran data terlalu besar.'] });
    }

    // Kesalahan validasi zod
    if (err?.name === 'ZodError') {
        const issues = (err.issues ?? []).map((issue) => {
            const where = issue.path?.length ? `${issue.path.join('.')}: ` : '';
            return `${where}${issue.message}`;
        });

        return res.status(422).json({
            error: issues.length ? issues : ['Data yang dikirim tidak valid.'],
        });
    }

    // Kesalahan aplikasi
    if (err instanceof AppError) {
        const body = { error: [err.message] };

        if (err.code) {
            body.code = err.code;
        }

        if (err.details) {
            body.details = err.details;
        }

        return res.status(err.status).json(body);
    }

    // Kesalahan tak terduga
    const id = randomUUID();

    console.error(`[error:${id}]`, req.method, req.originalUrl, err);

    return res.status(500).json({
        id,
        error: ['Terjadi kesalahan pada server.'],
    });
};
