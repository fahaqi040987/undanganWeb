/**
 * @param {unknown} value
 * @returns {boolean}
 */
const isPlainObject = (value) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        return false;
    }

    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
};

/**
 * Deep merge dua objek.
 * - Objek bersarang digabung rekursif (field yang tidak dikirim tetap dipertahankan).
 * - Array dan nilai primitif DIGANTI, bukan digabung.
 * - `undefined` di `patch` tidak menimpa nilai lama.
 *
 * @param {any} base
 * @param {any} patch
 * @returns {any}
 */
export const deepMerge = (base, patch) => {
    if (!isPlainObject(base) || !isPlainObject(patch)) {
        return patch === undefined ? base : patch;
    }

    const result = { ...base };

    for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) {
            continue;
        }

        result[key] = isPlainObject(value) && isPlainObject(base[key])
            ? deepMerge(base[key], value)
            : value;
    }

    return result;
};
