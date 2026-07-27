import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { SandboxService } from '../services/simulation/sandbox.service.js';

export class SandboxController {
  static async create(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, name } = req.body;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      
      const sandboxId = await SandboxService.createSandbox(projectId, orgId, name || 'Implementation Draft');
      return res.json({ success: true, sandboxId });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  static async simulate(req: AuthenticatedRequest, res: Response) {
    try {
      const { sandboxId, changeMessage } = req.body;
      const result = await SandboxService.simulateChange(sandboxId, changeMessage);
      return res.json({ success: true, result });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }
}
