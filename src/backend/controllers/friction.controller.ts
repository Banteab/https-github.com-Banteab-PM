import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { FrictionService } from '../services/ai/friction.service.js';

export class FrictionController {
  static async log(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      await FrictionService.logFriction(projectId, orgId, req.body);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }

  static getReport(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      const report = FrictionService.getFrictionReport(projectId, orgId);
      res.json(report);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }
}
