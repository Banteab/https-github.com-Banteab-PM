import { Request, Response, NextFunction } from 'express';
import { admin } from '../lib/firebase-admin.js';
import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export interface TenantContext {
  userId: string;
  email: string;
  orgId: string;
  role: string;
  orgStatus: string;
  permissions: string[];
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    userId: string;
    email: string;
    username?: string;
    githubId?: string;
    onboarded?: boolean;
  };
  tenant?: TenantContext;
}

export const authenticate = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.split('Bearer ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    
    // 1. Resolve User
    let user = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.uid) as any;

    if (!user) {
      try {
        const orgId = uuidv4();
        db.transaction(() => {
          // 1. Create Organization
          db.prepare('INSERT INTO organizations (id, name, ownerId) VALUES (?, ?, ?)')
            .run(orgId, 'My Workspace', decoded.uid);

          // 2. Create User with orgId
          db.prepare('INSERT INTO users (id, email, name, onboarded, orgId) VALUES (?, ?, ?, ?, ?)')
            .run(decoded.uid, decoded.email || `${decoded.uid}@placeholder.local`, decoded.name || 'Developer', 0, orgId);

          // 3. Create Membership
          db.prepare('INSERT INTO memberships (id, userId, orgId, role) VALUES (?, ?, ?, ?)')
            .run(uuidv4(), decoded.uid, orgId, 'owner');
        })();
        
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.uid) as any;
      } catch (e: any) {
        console.error(`[Auth] Auto-provision user failure:`, e.message);
      }
      
      if (!user) {
        return res.status(401).json({ error: 'Identity resolution failed' });
      }
    }

    req.user = {
      id: decoded.uid,
      userId: decoded.uid,
      email: decoded.email || user?.email || '',
      username: user?.name || '',
      githubId: user?.githubId || '',
      onboarded: !!user?.onboarded
    };

    // 1b. Synchronize to Firestore (Background - don't let it block session if it's just sync)
    try {
      const { db: firestore } = await import('../lib/firebase-admin.js');
      const userDocRef = firestore.collection('users').doc(decoded.uid);
      const userDoc = await userDocRef.get();
      
      const userPayload = {
        id: decoded.uid,
        name: req.user.username,
        email: req.user.email,
        githubId: req.user.githubId,
        orgId: user?.orgId || null,
        onboarded: req.user.onboarded,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      };

      if (!userDoc.exists) {
        await userDocRef.set({
          ...userPayload,
          createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
      } else {
        const existing = userDoc.data();
        if (existing?.orgId !== userPayload.orgId || existing?.name !== userPayload.name) {
          await userDocRef.update(userPayload);
        }
      }
    } catch (fsError) {
      console.warn('[Auth] Firestore sync failed but continuing session:', fsError);
    }

    // 2. Resolve Active Org if provided, or fallback to primary membership/user org
    const orgId = req.headers['x-org-id'] as string;
    let membership: any = null;

    if (orgId) {
      membership = db.prepare(`
        SELECT m.*, o.status as orgStatus 
        FROM memberships m 
        JOIN organizations o ON m.orgId = o.id 
        WHERE m.userId = ? AND m.orgId = ?
      `).get(decoded.uid, orgId) as any;
    }

    if (!membership) {
      const targetOrg = user?.orgId;
      if (targetOrg) {
        membership = db.prepare(`
          SELECT m.*, o.status as orgStatus 
          FROM memberships m 
          JOIN organizations o ON m.orgId = o.id 
          WHERE m.userId = ? AND m.orgId = ?
        `).get(decoded.uid, targetOrg) as any;
      }
    }

    if (!membership) {
      membership = db.prepare(`
        SELECT m.*, o.status as orgStatus 
        FROM memberships m 
        JOIN organizations o ON m.orgId = o.id 
        WHERE m.userId = ?
        LIMIT 1
      `).get(decoded.uid) as any;
    }

    if (membership) {
      // Enforce Lifecycle
      if (membership.orgStatus === 'DELETED' || membership.orgStatus === 'PENDING_DELETE') {
        return res.status(410).json({ error: 'Organization has been deleted' });
      }

      req.tenant = {
        userId: decoded.uid,
        email: req.user.email,
        orgId: membership.orgId,
        role: membership.role,
        orgStatus: membership.orgStatus || 'ACTIVE',
        permissions: []
      };
    }

    next();
  } catch (error: any) {
    console.error('[Auth] Trace:', error.message);
    return res.status(401).json({ error: 'Session invalid' });
  }
};

export const requireTenant = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  if (!req.tenant) {
    return res.status(403).json({ error: 'Organization context required' });
  }

  // Blocking logic for suspended orgs
  if (req.tenant.orgStatus === 'SUSPENDED') {
    // Whitelist administrative routes for suspended orgs
    const isSecretRoute = req.path.includes('/saas/') || req.path.includes('/org/settings');
    if (!isSecretRoute) {
      return res.status(403).json({ 
        error: 'Organization suspended', 
        reason: 'Payment failure or policy violation. Please contact support.' 
      });
    }
  }

  next();
};

export const authenticateToken = authenticate;

export const requireOrg = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  if (!req.tenant?.orgId) {
    return res.status(403).json({ error: 'Organization context missing' });
  }
  next();
};

export const requireRole = (roles: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.tenant || !roles.includes(req.tenant.role)) {
      return res.status(403).json({ error: 'Unauthorized: Insufficient permissions within this organization' });
    }
    next();
  };
};
