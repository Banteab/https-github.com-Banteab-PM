import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { OutcomeService } from '../services/ai/outcome.service.js';

export class OutcomeController {
  static async evaluateAction(req: AuthenticatedRequest, res: Response) {
    try {
      const { actionId } = req.params;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      const result = await OutcomeService.evaluateActionOutcome(actionId, orgId);
      return res.status(200).json(result);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static getProjectOutcomes(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      const outcomes = OutcomeService.getProjectOutcomes(projectId, orgId);
      return res.status(200).json(outcomes);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async getReliabilityReport(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      const report = await OutcomeService.generateReliabilityReport(projectId, orgId);
      return res.status(200).json(report);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }
}
