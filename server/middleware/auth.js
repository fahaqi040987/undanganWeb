import { AppError } from '../lib/error.js';
import { extractBearer, verifyToken } from '../lib/jwt.js';
import { findById } from '../services/auth.service.js';

/**
 * Muat user dari token Bearer dan tempelkan ke req.user.
 * User selalu dibaca ulang dari database agar perubahan status
 * (nonaktif, dihapus) langsung berlaku tanpa menunggu token kedaluwarsa.
 *
 * @type {import('express').RequestHandler}
 */
export const requireAuth = async (req, res, next) => {
    const token = extractBearer(req);

    if (!token) {
        return next(AppError.unauthorized('Token autentikasi tidak ditemukan.'));
    }

    const payload = verifyToken(token);
    const user = await findById(payload.sub);

    if (!user) {
        return next(AppError.unauthorized('Akun tidak ditemukan.'));
    }

    if (!user.isActive) {
        return next(AppError.forbidden('Akun ini sedang dinonaktifkan.'));
    }

    req.user = user;
    req.tokenPayload = payload;

    return next();
};

/**
 * Batasi akses berdasarkan role.
 * @param {...string} roles
 * @returns {import('express').RequestHandler}
 */
export const requireRole = (...roles) => (req, res, next) => {
    if (!req.user) {
        return next(AppError.unauthorized());
    }

    if (!roles.includes(req.user.role)) {
        return next(AppError.forbidden('Anda tidak memiliki akses ke sumber daya ini.'));
    }

    return next();
};

/**
 * Tempelkan req.user jika token valid; lanjut tanpa error jika tidak.
 * @type {import('express').RequestHandler}
 */
export const optionalAuth = async (req, res, next) => {
    const token = extractBearer(req);

    if (!token) {
        return next();
    }

    try {
        const payload = verifyToken(token);
        const user = await findById(payload.sub);

        if (user?.isActive) {
            req.user = user;
        }
    } catch {
        // token tidak valid diabaikan untuk route opsional
    }

    return next();
};
