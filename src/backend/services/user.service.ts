import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key-for-mvp';

export class UserService {
  static async createUser(orgId: string, name: string, email: string, passwordPlain: string, role: string = 'member') {
    // Basic verification that organization exists
    const orgStmt = db.prepare('SELECT id FROM organizations WHERE id = ?');
    if (!orgStmt.get(orgId)) {
      throw new Error('Organization does not exist');
    }

    const id = uuidv4();
    const hashedPassword = await bcrypt.hash(passwordPlain, 10);
    
    const stmt = db.prepare(`
      INSERT INTO users (id, orgId, name, email, password, role)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(id, orgId, name, email, hashedPassword, role);
    
    return this.getUserById(id);
  }

  static getUserById(id: string) {
    const stmt = db.prepare('SELECT id, orgId, name, email, role, createdAt FROM users WHERE id = ?');
    return stmt.get(id);
  }

  static async authenticateUser(email: string, passwordPlain: string) {
    const stmt = db.prepare('SELECT * FROM users WHERE email = ?');
    const user = stmt.get(email) as any;

    if (!user) {
      throw new Error('Invalid credentials');
    }

    const isMatch = await bcrypt.compare(passwordPlain, user.password);
    if (!isMatch) {
      throw new Error('Invalid credentials');
    }

    // Include orgId in JWT. This is the core of our multi-tenant strategy
    const token = jwt.sign(
      { id: user.id, orgId: user.orgId, role: user.role },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    return {
      token,
      user: {
        id: user.id,
        orgId: user.orgId,
        name: user.name,
        email: user.email,
        role: user.role
      }
    };
  }
}
