import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import type { DbClient } from './db/database.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createBookingsRouter } from './routes/bookings.routes.js';
import { createLocationRouter } from './routes/location.routes.js';
import { createQueueRouter } from './routes/queue.routes.js';
import { createTemplesRouter } from './routes/temples.routes.js';
import { QueueHub } from './ws/queueHub.js';

export function createApp(
  db: DbClient,
  options?: { queueHub?: QueueHub; isTest?: boolean },
): { app: Express; queueHub: QueueHub } {
  const app = express();
  const queueHub = options?.queueHub ?? new QueueHub();
  const limiters = createRateLimiters(options?.isTest ?? env.nodeEnv === 'test');

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', limiters.generalLimiter);

  app.get('/api/health', async (_req, res) => {
    try {
      await db.queryOne('SELECT 1 AS ok');
      res.json({
        status: 'ok',
        dialect: db.dialect,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({ status: 'error', error: String(err) });
    }
  });

  app.use('/api/auth', limiters.authLimiter, createAuthRouter(db));
  app.use('/api/temples', createTemplesRouter(db));
  app.use('/api/location', limiters.geoLimiter, createLocationRouter(db));
  app.use('/api/bookings', limiters.bookingLimiter, createBookingsRouter(db, queueHub));

  const { publicQueueRouter, operatorQueueRouter } = createQueueRouter(db, queueHub);
  app.use('/api/queue', publicQueueRouter);
  app.use('/api/operator/queue', operatorQueueRouter);

  app.use('/api/admin', createAdminRouter(db, queueHub));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return { app, queueHub };
}
