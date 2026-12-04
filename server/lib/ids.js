import { customAlphabet } from 'nanoid';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

const generator = customAlphabet(ALPHABET, 20);
const lowerGenerator = customAlphabet(LOWER_ALPHABET, 32);

/**
 * ID ber-prefix agar mudah dibaca saat debugging.
 * @param {string} [prefix]
 * @returns {string}
 */
export const newId = (prefix = '') => prefix ? `${prefix}_${generator()}` : generator();

/**
 * Token acak huruf kecil (untuk access key / verification token).
 * @param {number} [length=32]
 * @returns {string}
 */
export const newToken = (length = 32) => {
    const gen = length === 32 ? lowerGenerator : customAlphabet(LOWER_ALPHABET, length);
    return gen();
};
