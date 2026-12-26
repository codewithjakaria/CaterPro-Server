import cors from 'cors';
import express from 'express';
import { errorHandlerMiddleware } from './middlewares/error-handler.middleware.js';
import { notFoundMiddleware } from './middlewares/not-found.middleware.js';
import healthRouter from './routes/health.routes.js';
import { mountAuthRoutes } from './routes/auth.routes.js';
import { createAdminRouter, createCustomerRouter, createManagerRouter } from './routes/private.routes.js';
import { createReadinessRouter } from './routes/readiness.routes.js';
import { createAdminCategoryRouter, createPublicCategoryRouter } from './routes/category.routes.js';
import { createManagerPackageRouter } from './routes/package.routes.js';
import { createPublicPackageRouter } from './routes/public-package.routes.js';
import { createCustomerBookingRouter } from './routes/customer-booking.routes.js';
import { createManagerBookingRouter } from './routes/manager-booking.routes.js';

export function createApp(env, database, auth) {
  const app = express();

  app.disable('x-powered-by');
  if (env.nodeEnv === 'production') app.set('trust proxy', 1);

  app.use(cors({
    origin(origin, callback) {
      if (!origin || origin === env.frontendUrl) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));

  mountAuthRoutes(app, auth);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/health', healthRouter);
  app.use('/api/ready', createReadinessRouter(database));
  app.use('/api/categories', createPublicCategoryRouter(database));
  app.use('/api/packages', createPublicPackageRouter(database));
  app.use('/api/admin/categories', createAdminCategoryRouter(database, auth, env));
  app.use('/api/customer/bookings', createCustomerBookingRouter(database, auth, env));
  app.use('/api/customer', createCustomerRouter(database, auth, env));
  app.use('/api/manager/packages', createManagerPackageRouter(database, auth, env));
  app.use('/api/manager/bookings', createManagerBookingRouter(database, auth, env));
  app.use('/api/manager', createManagerRouter(database, auth, env));
  app.use('/api/admin', createAdminRouter(database, auth, env));

  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
}
