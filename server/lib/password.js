import bcrypt from 'bcryptjs';

const ROUNDS = 12;

/**
 * @param {string} plain
 * @returns {Promise<string>}
 */
export const hashPassword = (plain) => bcrypt.hash(plain, ROUNDS);

/**
 * @param {string} plain
 * @param {string} hash
 * @returns {Promise<boolean>}
 */
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);
