import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class ProjectService {
  static async createProject(orgId: string, name: string, description: string = '', repoUrl: string = '', workspaceId: string | null = null) {
    const id = uuidv4();
    const stmt = db.prepare(`
      INSERT INTO projects (id, orgId, workspaceId, name, description, repoUrl)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(id, orgId, workspaceId, name, description, repoUrl);
    
    // Sync to Firestore for security rules
    try {
      const { getFirestore } = await import('../lib/firebase-admin.js');
      const fdb = getFirestore();
      await fdb.collection('projects').doc(id).set({
          id,
          orgId,
          name,
          description,
          repoUrl,
          createdAt: new Date(),
          updatedAt: new Date()
      }, { merge: true });
      console.log(`[ProjectService] Synced new project ${id} to Firestore`);
    } catch (e) {
      console.error(`[ProjectService] Failed to sync new project to Firestore:`, e);
    }
    
    return this.getProject(id, orgId);
  }

  static getProject(id: string, orgId: string) {
    console.log(`[ProjectService] Fetching project: id=${id}, orgId=${orgId}`);
    const stmt = db.prepare('SELECT * FROM projects WHERE id = ? AND orgId = ?');
    const project = stmt.get(id, orgId);
    console.log(`[ProjectService] Found project:`, project ? 'YES' : 'NO');
    return project;
  }

  static listProjects(orgId: string) {
    const stmt = db.prepare('SELECT * FROM projects WHERE orgId = ? ORDER BY createdAt DESC');
    return stmt.all(orgId);
  }

  static bulkSyncProjects(orgId: string, projects: any[]) {
    const stmt = db.prepare(`
      INSERT INTO projects (id, orgId, name, description, repoUrl, status, githubAccessToken, telegramBotToken, telegramChatId, aiAutonomyLevel)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        repoUrl = excluded.repoUrl,
        status = excluded.status,
        githubAccessToken = excluded.githubAccessToken,
        telegramBotToken = excluded.telegramBotToken,
        telegramChatId = excluded.telegramChatId,
        aiAutonomyLevel = excluded.aiAutonomyLevel,
        updatedAt = CURRENT_TIMESTAMP
    `);

    const transaction = db.transaction((projs) => {
      for (const p of projs) {
        stmt.run(
          p.id, orgId, p.name, p.description || '', p.repoUrl || '', p.status || 'active',
          p.githubAccessToken || null, p.telegramBotToken || null, p.telegramChatId || null,
          p.aiAutonomyLevel || 'approval_required'
        );
      }
    });

    transaction(projects);
  }

  static async updateProject(id: string, orgId: string, updates: any) {
    const allowedFields = [
      'name', 'description', 'repoUrl', 'githubAccessToken', 
      'workspaceId', 'status',
      'jiraUrl', 'jiraEmail', 'jiraToken', 'jiraProjectKey', 
      'telegramBotToken', 'telegramChatId', 'aiAutonomyLevel'
    ];
    
    console.log(`[ProjectService] Updating project ${id} for org ${orgId}`, updates);

    const fieldsToUpdate = Object.keys(updates).filter(f => allowedFields.includes(f));
    
    if (fieldsToUpdate.length === 0) {
      console.warn(`[ProjectService] No valid fields to update found in:`, Object.keys(updates));
      return;
    }

    const setClause = fieldsToUpdate.map(f => `${f} = ?`).join(', ');
    const values = fieldsToUpdate.map(f => updates[f]);
    
    const stmt = db.prepare(`UPDATE projects SET ${setClause}, updatedAt = CURRENT_TIMESTAMP WHERE id = ? AND orgId = ?`);
    const result = stmt.run(...values, id, orgId);
    
    if (result.changes === 0) {
      throw new Error(`Project update failed: Resource not found or access denied.`);
    }

    // Sync to Firestore
    try {
      const { getFirestore } = await import('../lib/firebase-admin.js');
      const fdb = getFirestore();
      const firestoreUpdates: any = { updatedAt: new Date(), orgId };
      fieldsToUpdate.forEach(f => {
        firestoreUpdates[f] = updates[f];
      });
      await fdb.collection('projects').doc(id).set(firestoreUpdates, { merge: true });
    } catch (e) {
      console.error(`[ProjectService] Failed to sync update to Firestore:`, e);
    }
  }

  static getExternalLogs(projectId: string, orgId: string) {
    const stmt = db.prepare('SELECT * FROM external_action_logs WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC');
    return stmt.all(projectId, orgId);
  }
}
