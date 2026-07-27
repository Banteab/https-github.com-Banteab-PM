import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ControlService } from '../services/autonomy/control.service.js';
import { ActionService } from '../services/ai/action.service.js';

export class AutonomyController {
  static async evaluateTrust(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      
      const report = await ControlService.calculateTrust(projectId, orgId);
      return res.status(200).json(report);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static getStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      
      const status = ControlService.getTrustStatus(projectId, orgId);
      return res.status(200).json(status);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async executeControlledAction(req: AuthenticatedRequest, res: Response) {
    try {
      const { actionId } = req.params;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      const action = ActionService.getAction(actionId, orgId);
      if (!action) return res.status(404).json({ error: 'Action not found' });

      // Check Autonomy Gate
      const gate = ControlService.canExecute(action.projectId, orgId, action.actionType);
      
      if (!gate.allowed) {
        return res.status(403).json({ 
          error: 'Autonomous execution blocked by Control Layer',
          reason: gate.reason,
          trustScore: ControlService.getTrustStatus(action.projectId, orgId).trustScore
        });
      }

      const result = await ActionService.executeAction(actionId, orgId);
      return res.json(result);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }
}
