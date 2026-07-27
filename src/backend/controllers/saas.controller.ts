import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { UsageService } from '../services/usage.service.js';
import { db } from '../db.js';

export class SaaSController {
  static async getOrgDetails(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Org context missing' });

      const org = db.prepare('SELECT * FROM organizations WHERE id = ?').get(orgId) as any;
      if (!org) return res.status(404).json({ error: 'Organization not found' });

      const usage = UsageService.getOrgUsage(orgId);
      const limits = UsageService.getPlanLimits(org.plan);

      return res.json({
        org,
        usage,
        limits
      });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  static async updatePlan(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const { plan } = req.body;

      if (!orgId) return res.status(403).json({ error: 'Org context missing' });
      if (!['free', 'pro', 'enterprise'].includes(plan)) {
        return res.status(400).json({ error: 'Invalid plan' });
      }

      db.prepare('UPDATE organizations SET plan = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?')
        .run(plan, orgId);

      return res.json({ success: true, plan });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }
}
