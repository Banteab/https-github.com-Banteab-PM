import { Request, Response } from 'express';
import { OrgService } from '../services/org.service.js';

export class OrgController {
  static create(req: Request, res: Response) {
    try {
      const { name, plan } = req.body;
      const ownerId = (req as any).user?.id;
      
      if (!name || !ownerId) {
        return res.status(400).json({ error: 'Organization name and user ID are required' });
      }

      const org = OrgService.createOrganization(name, ownerId, plan || 'free');
      return res.status(201).json(org);
    } catch (error: any) {
      console.error('Error creating organization:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }
}
