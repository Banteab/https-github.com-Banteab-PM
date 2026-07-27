import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { SecretService } from '../services/secret.service.js';

export class SecretController {
  static async list(req: AuthenticatedRequest, res: Response) {
    const orgId = req.tenant?.orgId;
    if (!orgId) return res.status(403).json({ error: 'Organization context missing' });

    const secrets = SecretService.listSecrets(orgId);
    return res.json(secrets);
  }

  static async set(req: AuthenticatedRequest, res: Response) {
    const orgId = req.tenant?.orgId;
    const { service, keyName, value } = req.body;

    if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
    if (!service || !keyName || !value) return res.status(400).json({ error: 'Missing fields' });

    try {
      await SecretService.setSecret(orgId, service, keyName, value);
      return res.json({ success: true });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  static async delete(req: AuthenticatedRequest, res: Response) {
    const orgId = req.tenant?.orgId;
    const { id } = req.params;

    if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
    
    SecretService.deleteSecret(id, orgId);
    return res.json({ success: true });
  }
}
