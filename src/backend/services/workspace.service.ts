import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class WorkspaceService {
  static createDefaultWorkspace(orgId: string) {
    const id = uuidv4();
    db.prepare('INSERT INTO workspaces (id, orgId, name, description) VALUES (?, ?, ?, ?)')
      .run(id, orgId, 'General', 'Default workspace for your projects');
    return id;
  }

  static createWorkspace(orgId: string, name: string, description?: string) {
    const id = uuidv4();
    db.prepare('INSERT INTO workspaces (id, orgId, name, description) VALUES (?, ?, ?, ?)')
      .run(id, orgId, name, description || null);
    return id;
  }

  static getWorkspaces(orgId: string) {
    return db.prepare('SELECT * FROM workspaces WHERE orgId = ?').all(orgId);
  }
}
