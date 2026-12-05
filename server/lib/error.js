/**
 * Kesalahan aplikasi terstruktur.
 * Semua respons error mengikuti bentuk { error: string[], id?: string }
 * agar cocok dengan penanganan di js/connection/request.js.
 */
export class AppError extends Error {
    /**
     * @param {number} status
     * @param {string} message
     * @param {{ code?: string, details?: unknown, expose?: boolean }} [options]
     */
    constructor(status, message, options = {}) {
        super(message);
        this.name = 'AppError';
        this.status = status;
        this.code = options.code ?? null;
        this.details = options.details ?? null;
        this.expose = options.expose ?? status < 500;
    }

    /** @param {string} message @param {object} [options] */
    static badRequest(message, options) {
        return new AppError(400, message, options);
    }

    /** @param {string} [message] @param {object} [options] */
    static unauthorized(message = 'Sesi tidak valid atau sudah berakhir.', options) {
        return new AppError(401, message, options);
    }

    /** @param {string} [message] @param {object} [options] */
    static forbidden(message = 'Anda tidak memiliki akses ke sumber daya ini.', options) {
        return new AppError(403, message, options);
    }

    /** @param {string} [message] @param {object} [options] */
    static notFound(message = 'Data tidak ditemukan.', options) {
        return new AppError(404, message, options);
    }

    /** @param {string} message @param {object} [options] */
    static conflict(message, options) {
        return new AppError(409, message, options);
    }

    /** @param {string} [message] @param {unknown} [details] */
    static unprocessable(message = 'Data yang dikirim tidak valid.', details) {
        return new AppError(422, message, { details });
    }

    /** @param {string} [message] @param {object} [options] */
    static tooMany(message = 'Terlalu banyak permintaan. Coba lagi nanti.', options) {
        return new AppError(429, message, options);
    }

    /** @param {string} [message] @param {object} [options] */
    static internal(message = 'Terjadi kesalahan pada server.', options) {
        return new AppError(500, message, options);
    }
}
