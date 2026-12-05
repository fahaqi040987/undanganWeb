import nodemailer from 'nodemailer';
import { config } from '../config.js';

/**
 * @type {import('nodemailer').Transporter|null}
 */
let transporter = null;

/**
 * @returns {import('nodemailer').Transporter}
 */
const getTransporter = () => {
    if (transporter) {
        return transporter;
    }

    transporter = nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.secure,
        auth: config.smtp.user
            ? { user: config.smtp.user, pass: config.smtp.pass }
            : undefined,
    });

    return transporter;
};

/**
 * Kirim email. Jika SMTP belum dikonfigurasi, email ditulis ke console
 * sehingga alur verifikasi tetap bisa diselesaikan saat development.
 *
 * @param {{ to: string, subject: string, text: string, html?: string }} mail
 * @returns {Promise<{ delivered: boolean, dev: boolean }>}
 */
export const sendMail = async ({ to, subject, text, html }) => {
    if (!config.smtp.enabled) {
        console.log(`\n[mail:dev] (SMTP belum dikonfigurasi)\n  To      : ${to}\n  Subject : ${subject}\n${text.replace(/^/gm, '  ')}\n`);

        return { delivered: false, dev: true };
    }

    await getTransporter().sendMail({
        from: config.smtp.from,
        to,
        subject,
        text,
        html: html ?? `<pre>${text}</pre>`,
    });

    return { delivered: true, dev: false };
};

/**
 * @param {{ to: string, name: string, token: string }} opt
 * @returns {Promise<{ delivered: boolean, dev: boolean }>}
 */
export const sendVerificationEmail = ({ to, name, token }) => {
    const link = `${config.appUrl}/dashboard.html?verify=${token}`;

    return sendMail({
        to,
        subject: `Verifikasi email ${config.appName}`,
        text: [
            `Halo ${name},`,
            '',
            'Terima kasih telah mendaftar. Klik tautan berikut untuk memverifikasi email Anda:',
            link,
            '',
            `Tautan berlaku ${config.token.emailVerifyHours} jam.`,
            'Abaikan email ini jika Anda tidak merasa mendaftar.',
        ].join('\n'),
    });
};

/**
 * @param {{ to: string, name: string, token: string }} opt
 * @returns {Promise<{ delivered: boolean, dev: boolean }>}
 */
export const sendResetEmail = ({ to, name, token }) => {
    const link = `${config.appUrl}/dashboard.html?reset=${token}`;

    return sendMail({
        to,
        subject: `Reset password ${config.appName}`,
        text: [
            `Halo ${name},`,
            '',
            'Kami menerima permintaan reset password. Klik tautan berikut:',
            link,
            '',
            `Tautan berlaku ${config.token.resetPasswordHours} jam.`,
            'Abaikan email ini jika Anda tidak meminta reset password.',
        ].join('\n'),
    });
};
