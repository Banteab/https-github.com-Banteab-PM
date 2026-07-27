import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { PilotService } from '../services/ai/pilot.service.js';

export class PilotController {
  static getReport(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      const report = PilotService.getPilotReport(projectId, orgId);
      res.json(report);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }

  static async logSync(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      await PilotService.logExternalSync(projectId, orgId, req.body);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }
}
