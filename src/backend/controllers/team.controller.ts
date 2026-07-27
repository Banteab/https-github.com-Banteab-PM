import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { TeamService } from '../services/team.service.js';
import { db } from '../db.js';

export class TeamController {
  static async listMembers(req: AuthenticatedRequest, res: Response) {
    const orgId = req.tenant?.orgId;
    if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

    const members = TeamService.getOrgMembers(orgId);
    return res.json(members);
  }

  static async inviteMember(req: AuthenticatedRequest, res: Response) {
    const orgId = req.tenant?.orgId;
    const inviterId = req.user?.id;
    const { email, role } = req.body;

    if (!orgId || !inviterId) return res.status(403).json({ error: 'Organization context missing' });
    if (!email || !role) return res.status(400).json({ error: 'Email and role required' });

    try {
      const invite = TeamService.createInvitation(orgId, email, role, inviterId);
      return res.json({ success: true, inviteId: invite.id });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  static async acceptInvite(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    const { token } = req.body;

    if (!userId) return res.status(403).json({ error: 'User missing' });
    if (!token) return res.status(400).json({ error: 'Token missing' });

    try {
      const orgId = await TeamService.acceptInvitation(token, userId);
      return res.json({ success: true, orgId });
    } catch (e: any) {
      return res.status(400).json({ error: e.message });
    }
  }

  static async removeMember(req: AuthenticatedRequest, res: Response) {
    const orgId = req.tenant?.orgId;
    const { userId } = req.params;

    if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
    
    TeamService.removeMember(orgId, userId);
    return res.json({ success: true });
  }
}
