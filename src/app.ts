import express, { Express, NextFunction, Request, Response } from 'express';
import path from 'path';
import { Pool } from 'pg';
import { PlanningRepository } from './repositories/planningRepository';
import { PlanningService } from './services/planningService';
import { planningRoutes } from './routes/planningRoutes';

export function createApp(pool: Pool): Express {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const repo = new PlanningRepository(pool);
  const service = new PlanningService(repo);

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api', planningRoutes(service));

  // Penangan kesalahan pusat: jangan sampai membocorkan respons 500 parsial yang menyertakan stack trace yang tidak tertangani.
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
