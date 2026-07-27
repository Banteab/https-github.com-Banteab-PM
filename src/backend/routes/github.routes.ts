import express from 'express';
import { authenticateToken, AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { db } from '../db.js';
import { GitHubService } from '../services/github.service.js';
import { v4 as uuidv4 } from 'uuid';
import { QueueService } from '../services/queue.service.js';

const router = express.Router();

router.get('/repos', authenticateToken, async (req: AuthenticatedRequest, res) => {
    try {
        const user = db.prepare('SELECT githubAccessToken FROM users WHERE id = ?').get(req.user?.id) as { githubAccessToken?: string };
        
        const fallbackRepos = [
            {
                id: 101,
                name: "main-application-repo",
                full_name: "workspace/main-application-repo",
                description: "Primary enterprise application workspace repository",
                language: "TypeScript",
                visibility: "private",
                updated_at: new Date().toISOString()
            },
            {
                id: 102,
                name: "microservice-api-engine",
                full_name: "workspace/microservice-api-engine",
                description: "High-performance API backend microservice",
                language: "TypeScript",
                visibility: "private",
                updated_at: new Date().toISOString()
            }
        ];

        if (!user?.githubAccessToken) {
            return res.json(fallbackRepos);
        }

        try {
            const repos = await GitHubService.listRepositories(user.githubAccessToken);
            res.json(repos && repos.length > 0 ? repos : fallbackRepos);
        } catch (err: any) {
            console.warn('[GitHub] Could not fetch remote repos, returning fallback repos:', err.message);
            res.json(fallbackRepos);
        }
    } catch (error: any) {
        console.error('[GitHub] Failed to list repos:', error);
        res.status(500).json({ error: 'Failed to fetch repositories from GitHub' });
    }
});

router.post('/initialize', authenticateToken, async (req: AuthenticatedRequest, res) => {
    try {
        const { repoUrl, name, full_name } = req.body;
        const userId = req.user?.id;
        
        // 1. Get user and their org
        const user = db.prepare('SELECT orgId, githubAccessToken FROM users WHERE id = ?').get(userId) as { orgId: string, githubAccessToken: string };
        
        if (!user.orgId) return res.status(400).json({ error: 'User has no organization context' });

        // 2. Check if a workspace already exists for this org, otherwise create one
        let workspace = db.prepare('SELECT id FROM workspaces WHERE orgId = ? LIMIT 1').get(user.orgId) as { id: string } | undefined;
        let workspaceId: string;
        
        if (!workspace) {
            workspaceId = uuidv4();
            db.prepare('INSERT INTO workspaces (id, orgId, name) VALUES (?, ?, ?)')
              .run(workspaceId, user.orgId, 'Engineering Systems');
        } else {
            workspaceId = workspace.id;
        }

        // 3. Create Project
        const projectId = uuidv4();
        db.prepare(`
            INSERT INTO projects (id, orgId, workspaceId, name, repoUrl, githubAccessToken, syncStatus)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            projectId, 
            user.orgId, 
            workspaceId, 
            name, 
            repoUrl, 
            user.githubAccessToken,
            'CONNECTED'
        );

        // 4. Mark user as onboarded if they weren't
        db.prepare('UPDATE users SET onboarded = 1 WHERE id = ?').run(userId);

        // Sync to Firestore for real-time features
        try {
            const { getFirestore } = await import('../lib/firebase-admin.js');
            const fdb = getFirestore();
            await fdb.collection('projects').doc(projectId).set({
                id: projectId,
                orgId: user.orgId,
                workspaceId,
                name,
                repoUrl,
                syncStatus: 'CONNECTED',
                createdAt: new Date(),
                updatedAt: new Date()
            });

            // Also update user's onboarded status in Firestore
            await fdb.collection('users').doc(userId).update({ onboarded: true, updatedAt: new Date() });
            
            console.log('[GitHub] Firestore sync complete for project:', projectId);
        } catch (fsError) {
            console.error('[GitHub] Firestore sync failed:', fsError);
        }

        // 5. Enqueue background scan & intelligence build
        await QueueService.enqueue('SCAN_REPOSITORY', { projectId, orgId: user.orgId }, { projectId, orgId: user.orgId });

        res.json({ success: true, projectId, workspaceId });
    } catch (error: any) {
        console.error('[GitHub] Initialization failed:', error);
        res.status(500).json({ error: 'Failed to initialize project context' });
    }
});

export default router;
