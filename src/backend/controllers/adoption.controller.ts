import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { AdoptionService } from '../services/ai/adoption.service.js';

export class AdoptionController {
  static getReport(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Missing organization' });

      const report = AdoptionService.getAdoptionReport(projectId, orgId);
      return res.json(report);
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  static async logOverride(req: AuthenticatedRequest, res: Response) {
    try {
      const { actionId } = req.params;
      const { reason, humanAction } = req.body;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Missing organization' });

      await AdoptionService.logOverride(actionId, orgId, reason, humanAction);
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }
}
