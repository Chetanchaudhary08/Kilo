import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env, hasGemini, hasOpenAI } from './config/env';
import { connectDB, disconnectDB, pingDB } from './config/db';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimit';
import { usersRouter } from './routes/users';
import { logsRouter } from './routes/logs';
import { hydrationRouter } from './routes/hydration';
import { weightRouter } from './routes/weight';
import { analyticsRouter } from './routes/analytics';
import { foodsRouter } from './routes/foods';
import { recipesRouter } from './routes/recipes';
import { plannerRouter } from './routes/planner';
import { squadRouter } from './routes/squad';
import { aiRouter } from './routes/ai';
import type { HealthResponse } from './types/api';

const VERSION = '1.0.0';

export function createApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1); // Railway sits behind one proxy hop
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors()); // native app: open CORS

  // Body limits: 10 MB on AI routes (photos), 100 KB everywhere else.
  const bigJson = express.json({ limit: '10mb' });
  const smallJson = express.json({ limit: '100kb' });
  app.use((req, res, next) => (req.path.startsWith('/api/ai') ? bigJson(req, res, next) : smallJson(req, res, next)));

  app.get('/health', async (_req, res) => {
    const dbUp = await pingDB();
    const body: HealthResponse = {
      ok: dbUp,
      db: dbUp ? 'up' : 'down',
      ai: { gemini: hasGemini(), openai: hasOpenAI() },
      version: VERSION,
      time: new Date().toISOString(),
    };
    res.status(dbUp ? 200 : 503).json(body);
  });

  app.use('/api', generalLimiter);
  app.use('/api/users', usersRouter);
  app.use('/api/logs', logsRouter);
  app.use('/api/hydration', hydrationRouter);
  app.use('/api/weight', weightRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/foods', foodsRouter);
  app.use('/api/recipes', recipesRouter);
  app.use('/api/planner', plannerRouter);
  app.use('/api/squad', squadRouter);
  app.use('/api/ai', aiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

async function main(): Promise<void> {
  await connectDB();
  const app = createApp();
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    // eslint-disable-next-line no-console
    console.log(`[kilo] API listening on :${env.PORT} (gemini: ${hasGemini()}, openai: ${hasOpenAI()})`);
  });

  const shutdown = (signal: string) => {
    // eslint-disable-next-line no-console
    console.log(`[kilo] ${signal} received, shutting down`);
    server.close(() => {
      void disconnectDB().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[kilo] failed to start:', err);
    process.exit(1);
  });
}
