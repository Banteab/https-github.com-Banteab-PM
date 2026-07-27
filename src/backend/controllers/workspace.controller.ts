import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { admin, getFirestore } from '../lib/firebase-admin.js';
import { FieldValue, FieldPath } from 'firebase-admin/firestore';
import { db as sqlDb } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class WorkspaceController {
  static async create(req: AuthenticatedRequest, res: Response) {
    const { name } = req.body;
    const user = req.user;

    if (!user) return res.status(401).json({ error: 'Auth context missing' });
    if (!name) return res.status(400).json({ error: 'Workspace name required' });

    try {
      const db = getFirestore();
      
      // Use a batch to create workspace and member atomicity
      const batch = db.batch();
      
      const workspaceRef = db.collection('workspaces').doc();
      const workspaceId = workspaceRef.id;
      
      batch.set(workspaceRef, {
        name,
        ownerId: user.userId,
        createdAt: FieldValue.serverTimestamp(),
      });

      const memberRef = db.collection('workspace_members').doc();
      batch.set(memberRef, {
        userId: user.userId,
        workspaceId: workspaceId,
        role: 'owner',
        createdAt: FieldValue.serverTimestamp(),
      });

      // Mark user as onboarded
      const userRef = db.collection('users').doc(user.userId);
      batch.set(userRef, { onboarded: true }, { merge: true });

      await batch.commit();

      // SYNC TO SQLITE
      // This ensures that the auth middleware and other SQL-based components recognize the new organization
      try {
        sqlDb.transaction(() => {
          // 1. Ensure user exists in SQL (should already, but safe check)
          const sqlUser = sqlDb.prepare('SELECT id FROM users WHERE id = ?').get(user.userId);
          if (!sqlUser) {
            sqlDb.prepare('INSERT INTO users (id, name, email, onboarded) VALUES (?, ?, ?, 1)')
              .run(user.userId, user.username || 'User', user.email);
          } else {
            sqlDb.prepare('UPDATE users SET onboarded = 1 WHERE id = ?').run(user.userId);
          }

          // 2. Create Organization in SQL using the same ID as Firestore
          sqlDb.prepare('INSERT OR IGNORE INTO organizations (id, name, ownerId) VALUES (?, ?, ?)')
            .run(workspaceId, name, user.userId);

          // 3. Create Membership in SQL
          sqlDb.prepare('INSERT OR IGNORE INTO memberships (id, userId, orgId, role) VALUES (?, ?, ?, ?)')
            .run(uuidv4(), user.userId, workspaceId, 'owner');
        })();
        console.log(`[Workspace Sync] Successfully synced workspace ${workspaceId} to SQLite`);
      } catch (sqlError) {
        console.error('[Workspace Sync] Failed to sync to SQLite:', sqlError);
        // We don't fail the request yet, but this might cause issues later.
      }

      res.status(201).json({
        id: workspaceId,
        name,
      });
    } catch (error: any) {
      console.error('Workspace creation error:', error);
      res.status(500).json({ error: 'Failed to create workspace', details: error.message });
    }
  }

  static async list(req: AuthenticatedRequest, res: Response) {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Auth context missing' });

    try {
      const db = getFirestore();
      const memberships = await db.collection('workspace_members')
        .where('userId', '==', user.userId)
        .get();

      const workspaceIds = memberships.docs.map(doc => doc.data().workspaceId);
      
      if (workspaceIds.length === 0) return res.json([]);

      const workspacesQuery = await db.collection('workspaces')
        .where(FieldPath.documentId(), 'in', workspaceIds)
        .get();

      const workspaces = workspacesQuery.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      res.json(workspaces);
    } catch (error: any) {
      console.error('Workspace list error:', error);
      res.status(500).json({ error: 'Failed to list workspaces', details: error.message });
    }
  }
}
