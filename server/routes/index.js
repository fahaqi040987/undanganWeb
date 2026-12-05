import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { authRouter } from './auth.routes.js';
import { userRouter } from './user.routes.js';
import { invitationRouter } from './invitation.routes.js';
import { themeRouter } from './theme.routes.js';
import { publicRouter } from './public.routes.js';
import { catalogRouter } from './catalog.routes.js';
import { orderRouter } from './order.routes.js';
import { guestRouter } from './guest.routes.js';
import { adminRouter } from './admin.routes.js';
import { mediaRouter } from './media.routes.js';

/**
 * Router utama yang dipasang pada prefix /api.
 */
export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(authRouter);
apiRouter.use(themeRouter);
apiRouter.use(catalogRouter);
apiRouter.use(publicRouter);
apiRouter.use(userRouter);
apiRouter.use(invitationRouter);
apiRouter.use(orderRouter);
apiRouter.use(mediaRouter);
apiRouter.use(guestRouter);
apiRouter.use(adminRouter);
