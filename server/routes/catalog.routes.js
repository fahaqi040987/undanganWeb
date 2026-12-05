import { asc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../db/client.js';
import { paymentAccounts } from '../db/schema.js';
import * as planService from '../services/plan.service.js';
import * as themeService from '../services/theme.service.js';

export const catalogRouter = Router();

/**
 * GET /api/plans?theme_id=...
 * Harga efektif memperhitungkan override per tema.
 */
catalogRouter.get('/plans', async (req, res) => {
    const themeId = String(req.query.theme_id ?? '').trim() || null;

    res.json({ data: await planService.listActive(themeId) });
});

/**
 * GET /api/payment-accounts
 * Tujuan transfer/QRIS yang aktif (diatur admin).
 */
catalogRouter.get('/payment-accounts', async (req, res) => {
    const rows = await db.select()
        .from(paymentAccounts)
        .where(eq(paymentAccounts.isActive, true))
        .orderBy(asc(paymentAccounts.sortOrder));

    res.json({
        data: rows.map((row) => ({
            id: row.id,
            method: row.method,
            label: row.label,
            bank_name: row.bankName,
            account_number: row.accountNumber,
            account_name: row.accountName,
            qris_image: row.qrisImage,
            instructions: row.instructions,
        })),
    });
});

/**
 * GET /api/catalog
 * Satu permintaan untuk halaman langganan: tema aktif + paket + rekening.
 */
catalogRouter.get('/catalog', async (req, res) => {
    const themeId = String(req.query.theme_id ?? '').trim() || null;
    const accounts = await db.select()
        .from(paymentAccounts)
        .where(eq(paymentAccounts.isActive, true))
        .orderBy(asc(paymentAccounts.sortOrder));

    res.json({
        data: {
            themes: await themeService.listActive(),
            plans: await planService.listActive(themeId),
            payment_accounts: accounts.map((row) => ({
                id: row.id,
                method: row.method,
                label: row.label,
                bank_name: row.bankName,
                account_number: row.accountNumber,
                account_name: row.accountName,
                qris_image: row.qrisImage,
                instructions: row.instructions,
            })),
        },
    });
});
