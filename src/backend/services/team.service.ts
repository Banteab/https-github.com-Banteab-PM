import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

export class TeamService {
  static createInvitation(orgId: string, email: string, role: string, invitedBy: string) {
    const token = crypto.randomBytes(32).toString('hex');
    const id = uuidv4();
    db.prepare(`
      INSERT INTO user_invitations (id, orgId, email, role, token, invitedBy)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, orgId, email, role, token, invitedBy);
    
    // In a real app, send an email here
    console.log(`[Team] Invitation created for ${email} in org ${orgId}. Token: ${token}`);
    return { id, token };
  }

  static getInvitation(token: string) {
    return db.prepare('SELECT * FROM user_invitations WHERE token = ? AND status = "pending"').get(token) as any;
  }

  static async acceptInvitation(token: string, userId: string) {
    const invite = this.getInvitation(token);
    if (!invite) throw new Error('Invalid or expired invitation');

    const transaction = db.transaction(() => {
      // 1. Update user with orgId and role
      db.prepare('UPDATE users SET orgId = ?, role = ? WHERE id = ?')
        .run(invite.orgId, invite.role, userId);

      // 2. Mark invite as accepted
      db.prepare('UPDATE user_invitations SET status = "accepted" WHERE id = ?')
        .run(invite.id);
    });

    transaction();
    return invite.orgId;
  }

  static getOrgMembers(orgId: string) {
    return db.prepare(`
      SELECT id, name, email, role, createdAt 
      FROM users 
      WHERE orgId = ?
    `).all(orgId);
  }

  static removeMember(orgId: string, userId: string) {
    // Cannot remove the owner this way for now
    db.prepare('UPDATE users SET orgId = NULL, role = "developer" WHERE id = ? AND orgId = ?')
      .run(userId, orgId);
  }
}
