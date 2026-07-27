import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ShadowService } from '../services/ai/shadow.service.js';

export class ShadowController {
  static async getComparison(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const report = await ShadowService.generateComparisonReport(projectId, orgId);
      return res.status(200).json(report);
    } catch (e: any) {
      console.error('API Error in shadow getComparison:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async runManualAnalysis(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      // Run shadow analysis on the last 5 commits for this project
      // (Simplified manual trigger)
      await ShadowService.generateShadowReport(projectId, orgId);
      await ShadowService.generateShadowActions(projectId, orgId);

      return res.status(200).json({ success: true, message: 'Shadow analysis triggered' });
    } catch (e: any) {
      console.error('API Error in shadow runManualAnalysis:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }
}
