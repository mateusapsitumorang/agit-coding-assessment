import { Router, Request, Response } from 'express';
import { PlanningService, ValidationError } from '../services/planningService';

// Docs: https://expressjs.com/en/guide/routing.html
export function planningRoutes(service: PlanningService): Router {
  const router = Router();

  // Create / process planning
  router.post('/plannings', async (req: Request, res: Response) => {
    try {
      const { record, isReplay } = await service.processPlanning(req.body ?? {});
      res.status(isReplay ? 200 : 201).json({
        replay: isReplay,
        data: record,
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(400).json({ error: err.message });
      }
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // List history (paginated)
  router.get('/plannings', async (req: Request, res: Response) => {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 10);
    try {
      const { items, total } = await service.getHistory(page, pageSize);
      res.json({ data: items, page, pageSize, total });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // View detail
  router.get('/plannings/:id', async (req: Request, res: Response) => {
    try {
      const record = await service.getDetail(req.params.id);
      if (!record) return res.status(404).json({ error: 'Planning not found' });
      res.json({ data: record });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}
