import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validated } from '../middleware/validate.js';
import {
    createThemeSchema, updateThemeSchema,
    createPlanSchema, updatePlanSchema,
    createAccountSchema, updateAccountSchema,
} from '../validators/admin.validator.js';
import * as adminService from '../services/admin.service.js';
import * as themeService from '../services/theme.service.js';
import * as planService from '../services/plan.service.js';

export const adminRouter = Router();

const adminOnly = [requireAuth, requireRole('super_admin')];

adminRouter.use('/admin', adminOnly);

/* ------------------------------------------------------------------ *
 * Statistik
 * ------------------------------------------------------------------ */

adminRouter.get('/admin/stats', async (req, res) => {
    res.json({
        data: {
            ...await adminService.platformStats(),
            recent_orders: await adminService.recentOrders(),
        },
    });
});

/* ------------------------------------------------------------------ *
 * Tenant
 * ------------------------------------------------------------------ */

adminRouter.get('/admin/tenants', async (req, res) => {
    res.json({ data: await adminService.listTenants() });
});

adminRouter.post('/admin/tenants/:id/toggle', async (req, res) => {
    res.json({ status: true, data: await adminService.toggleTenantActive(String(req.params.id)) });
});

/* ------------------------------------------------------------------ *
 * Tema
 * ------------------------------------------------------------------ */

adminRouter.get('/admin/themes', async (req, res) => {
    res.json({ data: await themeService.listAll() });
});

adminRouter.post('/admin/themes', validate(createThemeSchema), async (req, res) => {
    const created = await adminService.createTheme(validated(req));

    res.status(201).json({ status: true, data: themeService.serialize(created) });
});

adminRouter.patch('/admin/themes/:id', validate(updateThemeSchema), async (req, res) => {
    const updated = await adminService.updateTheme(String(req.params.id), validated(req));

    res.json({ status: true, data: themeService.serialize(updated) });
});

adminRouter.delete('/admin/themes/:id', async (req, res) => {
    res.json({ status: true, data: await adminService.removeTheme(String(req.params.id)) });
});

/* ------------------------------------------------------------------ *
 * Paket & harga
 * ------------------------------------------------------------------ */

adminRouter.get('/admin/plans', async (req, res) => {
    res.json({ data: await planService.listAll() });
});

adminRouter.post('/admin/plans', validate(createPlanSchema), async (req, res) => {
    const created = await adminService.createPlan(validated(req));

    res.status(201).json({ status: true, data: planService.serialize(created) });
});

adminRouter.patch('/admin/plans/:id', validate(updatePlanSchema), async (req, res) => {
    const updated = await adminService.updatePlan(String(req.params.id), validated(req));

    res.json({ status: true, data: planService.serialize(updated) });
});

adminRouter.delete('/admin/plans/:id', async (req, res) => {
    res.json({ status: true, data: await adminService.removePlan(String(req.params.id)) });
});

/* ------------------------------------------------------------------ *
 * Akun pembayaran
 * ------------------------------------------------------------------ */

adminRouter.get('/admin/accounts', async (req, res) => {
    res.json({ data: await adminService.listAccounts() });
});

adminRouter.post('/admin/accounts', validate(createAccountSchema), async (req, res) => {
    const created = await adminService.createAccount(validated(req));

    res.status(201).json({ status: true, data: created });
});

adminRouter.patch('/admin/accounts/:id', validate(updateAccountSchema), async (req, res) => {
    const updated = await adminService.updateAccount(String(req.params.id), validated(req));

    res.json({ status: true, data: updated });
});

adminRouter.delete('/admin/accounts/:id', async (req, res) => {
    res.json({ status: true, data: await adminService.removeAccount(String(req.params.id)) });
});
