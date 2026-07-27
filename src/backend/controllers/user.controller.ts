import { Request, Response } from 'express';
import { UserService } from '../services/user.service.js';

export class UserController {
  static async create(req: Request, res: Response) {
    try {
      const { orgId, name, email, password, role } = req.body;
      
      if (!orgId || !name || !email || !password) {
        return res.status(400).json({ error: 'orgId, name, email, and password are required' });
      }

      const user = await UserService.createUser(orgId, name, email, password, role);
      return res.status(201).json(user);
    } catch (error: any) {
      console.error('Error creating user:', error);
      if (error.message.includes('UNIQUE constraint')) {
        return res.status(400).json({ error: 'Email already in use' });
      }
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const result = await UserService.authenticateUser(email, password);
      return res.json(result);
    } catch (error: any) {
      return res.status(401).json({ error: error.message || 'Authentication failed' });
    }
  }
}
