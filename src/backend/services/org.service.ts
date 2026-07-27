import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class OrgService {
  static createOrganization(name: string, ownerId: string, plan: string = 'free') {
    const id = uuidv4();
    
    db.transaction(() => {
      const stmt = db.prepare(`
        INSERT INTO organizations (id, name, ownerId, plan)
        VALUES (?, ?, ?, ?)
      `);
      stmt.run(id, name, ownerId, plan);

      const membershipStmt = db.prepare(`
        INSERT INTO memberships (id, userId, orgId, role)
        VALUES (?, ?, ?, 'owner')
      `);
      membershipStmt.run(uuidv4(), ownerId, id);
    })();
    
    return this.getOrganization(id);
  }

  static getOrganization(id: string) {
    const stmt = db.prepare('SELECT * FROM organizations WHERE id = ?');
    return stmt.get(id);
  }

  static syncOrganization(id: string, name: string, ownerId: string) {
    db.transaction(() => {
      const stmt = db.prepare(`
        INSERT INTO organizations (id, name, ownerId)
        VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          ownerId = excluded.ownerId
      `);
      stmt.run(id, name, ownerId);

      const membershipStmt = db.prepare(`
        INSERT OR IGNORE INTO memberships (id, userId, orgId, role)
        VALUES (?, ?, ?, 'owner')
      `);
      membershipStmt.run(uuidv4(), ownerId, id);
    })();
  }
}
