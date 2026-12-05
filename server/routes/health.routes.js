import { Router } from 'express';
import { ping } from '../db/client.js';
import { config } from '../config.js';

export const healthRouter = Router();

healthRouter.get('/health', (req, res) => {
    const db = ping();

    res.status(db.ok ? 200 : 503).json({
        status: db.ok ? 'ok' : 'degraded',
        db: db.ok ? 'ok' : db.error,
        env: config.env,
        app: config.appName,
        ts: new Date().toISOString(),
    });
});
