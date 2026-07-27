import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ActionService } from '../services/ai/action.service.js';
import { ControlService } from '../services/autonomy/control.service.js';

export class ActionController {
  static acceptAction(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const actionId = req.params.id;
      
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      ActionService.updateActionStatus(actionId, 'accepted', orgId);
      return res.json({ success: true, status: 'accepted' });
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static rejectAction(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const actionId = req.params.id;
      
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      ActionService.updateActionStatus(actionId, 'rejected', orgId);
      return res.json({ success: true, status: 'rejected' });
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async executeAction(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const actionId = req.params.id;
      
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

      const action = ActionService.getAction(actionId, orgId);
      if (!action) return res.status(404).json({ error: 'Action not found' });

      // TRUST GATE
      const gate = ControlService.canExecute(action.projectId, orgId, action.actionType);
      if (!gate.allowed) {
        return res.status(403).json({ 
          error: 'Autonomous execution blocked by Control Layer',
          reason: gate.reason
        });
      }

      const result = await ActionService.executeAction(actionId, orgId);
      return res.json(result);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }
}
