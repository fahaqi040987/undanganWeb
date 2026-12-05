import { config } from '../config.js';
import { expireOverdue } from '../services/subscription.service.js';

const SIX_HOURS = 6 * 60 * 60 * 1000;

/**
 * Jalankan pengecekan langganan kedaluwarsa secara berkala.
 * @returns {() => void} fungsi untuk menghentikan job
 */
export const startExpireJob = () => {
    if (config.isTest) {
        return () => {};
    }

    /**
     * @returns {Promise<void>}
     */
    const run = async () => {
        try {
            const result = await expireOverdue();

            if (result.expired > 0 || result.invitations > 0) {
                console.log(`[job] langganan kedaluwarsa: ${result.expired} langganan, ${result.invitations} undangan diperbarui`);
            }
        } catch (err) {
            console.error('[job] gagal memproses langganan kedaluwarsa:', err);
        }
    };

    // Jalankan sekali saat boot, lalu tiap 6 jam.
    const timer = setTimeout(run, 5000);
    const interval = setInterval(run, SIX_HOURS);

    return () => {
        clearTimeout(timer);
        clearInterval(interval);
    };
};
