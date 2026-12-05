import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { AppError } from './error.js';

/**
 * @param {{ sub: string, role: string }} payload
 * @returns {string}
 */
export const signToken = (payload) => jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
    issuer: config.jwt.issuer,
});

/**
 * @param {string} token
 * @returns {{ sub: string, role: string, iat: number, exp: number }}
 */
export const verifyToken = (token) => {
    try {
        return /** @type {any} */ (jwt.verify(token, config.jwt.secret, {
            issuer: config.jwt.issuer,
        }));
    } catch {
        throw AppError.unauthorized('Sesi tidak valid atau sudah berakhir.');
    }
};

/**
 * Ambil token Bearer dari header Authorization.
 * @param {import('express').Request} req
 * @returns {string|null}
 */
export const extractBearer = (req) => {
    const header = req.get('authorization');

    if (header && header.startsWith('Bearer ')) {
        return header.slice(7).trim();
    }

    return null;
};
