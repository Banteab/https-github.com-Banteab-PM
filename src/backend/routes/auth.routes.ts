import express from 'express';
import { GitHubService } from '../services/github.service.js';
import { admin } from '../lib/firebase-admin.js';
import crypto from 'crypto';
import { authenticateToken, AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {},
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
const router = express.Router();

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET || 'fallback-dev-jwt-secret-do-not-use-in-production';
  return secret;
};

router.get('/sandbox/login', async (req, res) => {
  try {
    const userId = 'sandbox_user';
    const resolvedOrgId = 'sandbox_org';
    const onboarded = false; // Let them experience the setup workflow!
    const profile = {
      username: 'Sandbox Developer',
      email: 'developer@sandboxed.io',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      githubId: 'sandbox_github',
      accessToken: 'sandbox_access_token'
    };

    // Check if sandbox user exists in SQLite
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user) {
      console.log('[Auth] Creating sandbox user in SQLite...');
      try {
        db.transaction(() => {
          // 1. Create Organization
          db.prepare('INSERT OR IGNORE INTO organizations (id, name, ownerId) VALUES (?, ?, ?)')
            .run(resolvedOrgId, "Sandbox Workspace", userId);

          // 2. Create User
          db.prepare('INSERT OR IGNORE INTO users (id, name, email, avatarUrl, githubId, githubAccessToken, orgId, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            .run(userId, profile.username, profile.email, profile.avatarUrl, profile.githubId, profile.accessToken, resolvedOrgId, 'sandbox_managed');

          // 3. Create Membership
          db.prepare('INSERT OR IGNORE INTO memberships (id, userId, orgId, role) VALUES (?, ?, ?, ?)')
            .run(uuidv4(), userId, resolvedOrgId, 'owner');
        })();
      } catch (error) {
        console.error('Error creating sandbox user context in SQLite:', error);
      }
    }

    // Generate custom token
    console.log('[Auth] Creating custom token for sandbox user...');
    const customToken = await admin.auth().createCustomToken(userId, { orgId: resolvedOrgId });

    // Sync to Firestore
    try {
      const { getFirestore } = await import('../lib/firebase-admin.js');
      const fdb = getFirestore();
      await fdb.collection('users').doc(userId).set({
        id: userId,
        name: profile.username,
        email: profile.email,
        avatarUrl: profile.avatarUrl,
        orgId: resolvedOrgId,
        onboarded: onboarded,
        updatedAt: new Date()
      }, { merge: true });

      await fdb.collection('organizations').doc(resolvedOrgId).set({
        id: resolvedOrgId,
        name: "Sandbox Workspace",
        ownerId: userId,
        updatedAt: new Date()
      }, { merge: true });
    } catch (fsError) {
      console.warn('[Auth] Firestore sync failed for sandbox user:', fsError);
    }

    return res.json({
      userId,
      customToken,
      onboarded,
      username: profile.username,
      email: profile.email,
      avatarUrl: profile.avatarUrl
    });
  } catch (error: any) {
    console.error('Sandbox Auth Error:', error);
    res.status(500).json({ error: 'Sandbox Auth Failed', message: error.message });
  }
});

router.get('/github/login', (req, res) => {
  try {
    const state = crypto.randomBytes(16).toString('hex');
    const redirectUri = `${process.env.APP_URL}/api/auth/github/callback`;
    
    // Store state in a short-lived cookie for validation
    res.cookie('oauth_state', state, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 10 * 60 * 1000 // 10 minutes
    });

    const url = GitHubService.getAuthUrl(redirectUri, state);
    res.redirect(url);
  } catch (error: any) {
    console.error('Login Setup Error:', error);
    res.status(500).json({ 
      error: 'Misconfigured Authentication', 
      message: error.message 
    });
  }
});

router.get('/github/callback', async (req, res) => {
  const { code, state } = req.query;
  const originalState = req.cookies.oauth_state;
  const redirectUri = `${process.env.APP_URL}/api/auth/github/callback`;

  // CSRF Protection
  if (!state || state !== originalState) {
    return res.status(403).send('Invalid state parameter (CSRF detected)');
  }

  res.clearCookie('oauth_state');

  if (!code) {
    return res.status(400).send('Missing authorization code');
  }

  try {
    const accessToken = await GitHubService.exchangeCodeForToken(code as string, redirectUri);
    const profile = await GitHubService.getUserProfile(accessToken);
    
    // Check SQLite for user
    const user = db.prepare('SELECT * FROM users WHERE githubId = ?').get(profile.githubId) as any;
    
    let userId: string;
    let resolvedOrgId: string;
    let onboarded = false;

    if (!user) {
      console.log('[Auth] No user found in SQLite, creating new one');
      userId = uuidv4();
      resolvedOrgId = uuidv4(); // Generate orgId early
      
      try {
        db.transaction(() => {
          // 1. Create Organization first (users.orgId depends on organizations.id)
          db.prepare('INSERT INTO organizations (id, name, ownerId) VALUES (?, ?, ?)')
            .run(resolvedOrgId, `${profile.username}'s Workspace`, userId);

          // 2. Create User (satisfies NOT NULL orgId constraint)
          db.prepare('INSERT INTO users (id, name, email, avatarUrl, githubId, githubAccessToken, orgId, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            .run(userId, profile.username, profile.email, profile.avatarUrl, profile.githubId, profile.accessToken, resolvedOrgId, 'oauth_managed');

          // 3. Create Membership
          db.prepare('INSERT INTO memberships (id, userId, orgId, role) VALUES (?, ?, ?, ?)')
            .run(uuidv4(), userId, resolvedOrgId, 'owner');
        })();
      } catch (error) {
        console.error('Error creating user context in SQL:', error);
        return res.status(500).send('Database initialization error');
      }
    } else {
      userId = user.id;
      resolvedOrgId = user.orgId;
      console.log('[Auth] User found in SQLite:', userId);
      onboarded = !!user.onboarded;
      
      // Update token
      db.prepare('UPDATE users SET githubAccessToken = ? WHERE id = ?').run(profile.accessToken, userId);
    }

    // Generate Firebase Custom Token using the SQL userId
    console.log('[Auth] Creating custom token for userId:', userId, 'with orgId:', resolvedOrgId);
    const customToken = await admin.auth().createCustomToken(userId, { orgId: resolvedOrgId });

    // Sync to Firestore for frontend real-time features
    try {
      const { getFirestore } = await import('../lib/firebase-admin.js');
      const fdb = getFirestore();
      await fdb.collection('users').doc(userId).set({
        id: userId,
        name: profile.username,
        email: profile.email,
        avatarUrl: profile.avatarUrl,
        orgId: resolvedOrgId,
        onboarded: onboarded,
        updatedAt: new Date()
      }, { merge: true });
      
      // Also ensure organization doc exists in Firestore
      await fdb.collection('organizations').doc(resolvedOrgId).set({
        id: resolvedOrgId,
        name: user ? `${profile.username}'s Workspace` : `${profile.username}'s Workspace`,
        ownerId: userId,
        updatedAt: new Date()
      }, { merge: true });
      
      console.log('[Auth] Firestore sync complete for user:', userId);
    } catch (fsError) {
      console.error('[Auth] Firestore sync failed:', fsError);
      // We continue even if firestore sync fails, as SQL is the primary source
    }

    res.send(`
      <html>
        <body style="background: black; color: #fbbf24; font-family: monospace; display: flex; align-items: center; justify-content: center; height: 100vh;">
          <script>
            window.opener.postMessage({ 
              type: 'OAUTH_AUTH_SUCCESS',
              userId: '${userId}',
              customToken: '${customToken}',
              onboarded: ${onboarded}
            }, '*');
            window.close();
          </script>
          <div style="text-align: center;">
            <h2 style="letter-spacing: -0.05em;">SYNC_COMPLETE</h2>
            <p style="font-size: 10px; opacity: 0.5;">SHAKING_HANDS_WITH_MESH...</p>
          </div>
        </body>
      </html>
    `);

  } catch (error: any) {
    console.error('Auth Callback Error:', error);
    res.status(500).send(`Auth failed: ${error.message}`);
  }
});

router.get('/me', authenticateToken, async (req: AuthenticatedRequest, res) => {
  res.json({
    user: req.user,
    tenant: req.tenant
  });
});

router.get('/debug/auth', authenticateToken, async (req: AuthenticatedRequest, res) => {
  res.json({
    user: req.user || null,
    headers: req.headers.authorization ? 'Present' : 'Missing'
  });
});

router.get('/organizations', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const results = db.prepare(`
      SELECT o.*, m.role 
      FROM organizations o
      JOIN memberships m ON o.id = m.orgId
      WHERE m.userId = ?
    `).all(req.user?.id);
    
    res.json(results);
  } catch (error) {
    console.error('Failed to fetch orgs:', error);
    res.status(500).json({ error: 'Failed to fetch organizations' });
  }
});

router.get('/organizations/:id/context', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const orgId = req.params.id;
    const userId = req.user?.id;

    // Verify membership
    const membership = db.prepare('SELECT role FROM memberships WHERE userId = ? AND orgId = ?').get(userId, orgId) as any;
    console.log('[Auth] Check membership for userId:', userId, 'orgId:', orgId, 'result:', !!membership);
    if (!membership) {
        console.warn(`[Auth] Returning 403: Access denied for ${userId} to org ${orgId}`);
        return res.status(403).json({ error: 'Access denied' });
    }

    const org = db.prepare('SELECT status, plan, metadata FROM organizations WHERE id = ?').get(orgId) as any;
    if (!org) return res.status(404).json({ error: 'Org not found' });

    res.json({
      status: org.status || 'ACTIVE',
      plan: org.plan || 'free',
      role: membership.role,
      metadata: org.metadata ? JSON.parse(org.metadata) : {}
    });
  } catch (error) {
    console.error('Failed to fetch org context:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/onboard', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    db.prepare('UPDATE users SET onboarded = 1 WHERE id = ?').run(req.user?.id);
    res.json({ success: true });
  } catch (error) {
    console.error('Failed to complete onboarding:', error);
    res.status(500).json({ error: 'Failed to complete onboarding' });
  }
});

router.post('/logout', (req, res) => {
  res.json({ success: true });
});

export default router;
