import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { GithubService } from '../integrations/github.service.js';
import { admin, getFirestore, db as firestore } from '../lib/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../db.js';
import crypto from 'crypto';

import { AuditService, LogEventType, LogStatus } from '../services/audit.service.js';
import { UsageService, MetricType } from '../services/usage.service.js';

export class GithubController {
  static async setupCallback(req: AuthenticatedRequest, res: Response) {
    const { installation_id, setup_action, workspace_id, state } = req.query;
    const user = req.user;

    if (!installation_id) return res.status(400).json({ error: 'Missing installation_id' });

    try {
      const db = getFirestore();
      
      // The workspace ID might be in 'workspace_id' or 'state' depending on how it was passed
      const targetWorkspaceId = (workspace_id || state) as string;
      console.log('[Github Setup] Callback received:', { installation_id, setup_action, targetWorkspaceId });
      
      let userId = user?.userId;
      
      // If user is missing (redirect from GitHub), try to find the owner of the workspace
      if (!userId && targetWorkspaceId) {
        console.log('[Github Setup] User missing from session, fetching owner for workspace:', targetWorkspaceId);
        const workspaceDoc = await db.collection('workspaces').doc(targetWorkspaceId).get();
        if (workspaceDoc.exists) {
          userId = workspaceDoc.data()?.ownerId;
          console.log('[Github Setup] Found owner ID:', userId);
        } else {
          console.warn('[Github Setup] Workspace doc not found for ID:', targetWorkspaceId);
        }
      }

      if (targetWorkspaceId) {
        console.log('[Github Setup] Creating integration doc for workspace:', targetWorkspaceId);
        await db.collection('github_integrations').doc(targetWorkspaceId).set({
          workspaceId: targetWorkspaceId,
          installationId: installation_id,
          installedBy: userId || 'unknown',
          createdAt: FieldValue.serverTimestamp(),
          status: 'active'
        });
        console.log('[Github Setup] Integration doc created successfully');
      } else {
        console.error('[Github Setup] No workspaceId found in callback');
      }

      // Send message to parent window and close if it's a popup, otherwise redirect
      res.send(`
        <html>
          <body style="background: black; color: #fbbf24; font-family: monospace; display: flex; align-items: center; justify-content: center; height: 100vh;">
            <script>
              const targetUrl = "/onboarding?step=2&workspaceId=${targetWorkspaceId}&github_installed=true";
              if (window.opener) {
                window.opener.postMessage({ type: 'GITHUB_INSTALL_SUCCESS', workspaceId: '${targetWorkspaceId}' }, '*');
                setTimeout(() => window.close(), 1000);
              } else {
                window.location.href = targetUrl;
              }
            </script>
            <div style="text-align: center;">
              <h2 style="letter-spacing: -0.05em;">LINK_SUCCESS</h2>
              <p style="font-size: 10px; opacity: 0.5;">AUTONOMY_ESTABLISHED. RETURNING_TO_BASE...</p>
            </div>
          </body>
        </html>
      `);
    } catch (error: any) {
      console.error('Setup callback error:', error);
      res.status(500).send('Failed to process GitHub App installation');
    }
  }

  static async getSetupStatus(req: AuthenticatedRequest, res: Response) {
    const { workspaceId } = req.params;
    console.log(`[Github Status] Checking status for workspace: ${workspaceId}`);
    
    try {
      const db = getFirestore();
      const doc = await db.collection('github_integrations').doc(workspaceId).get();
      
      if (doc.exists) {
        const data = doc.data();
        console.log(`[Github Status] Found integration doc:`, data);
        return res.status(200).json({ status: data?.status || 'active' });
      } else {
        console.log(`[Github Status] No integration doc found for: ${workspaceId}`);
        return res.status(200).json({ status: 'pending' });
      }
    } catch (error: any) {
      console.error('Status check error:', error);
      res.status(500).json({ error: 'Failed to check status' });
    }
  }

  static async getRepos(req: AuthenticatedRequest, res: Response) {
    try {
      const { workspaceId } = req.query;
      const orgId = req.tenant?.orgId;
      if (!orgId || !workspaceId) return res.status(400).json({ error: 'Missing organizationId or workspaceId' });

      const repos = await GithubService.getRepos(orgId, workspaceId as string);
      return res.status(200).json(repos);
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Error fetching repositories' });
    }
  }

  static async linkRepo(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, repoUrl, installationId } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId || !projectId || !repoUrl) {
         return res.status(400).json({ error: 'Missing required fields' });
      }

      await GithubService.linkRepoAndSetupWebhook(projectId, orgId, repoUrl, installationId);
      
      // Enqueue sync jobs async (do not await)
      import('../services/queue.service.js').then(({ QueueService }) => {
        QueueService.enqueue('SYNC_COMMITS', { projectId, orgId });
        QueueService.enqueue('SYNC_REPO_TREE', { projectId, orgId });
        QueueService.enqueue('BUILD_REPO_INTELLIGENCE', { projectId, orgId });
      });

      return res.status(200).json({ success: true, message: 'Repository linked, syncing started' });
    } catch (e: any) {
      console.error('Failed to link repo', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async getSyncProgress(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId || !projectId) return res.status(400).json({ error: 'Missing fields' });

      const project = db.prepare('SELECT syncStatus, webhookRegistered, commitsSynced, repoTreeBuilt, intelligenceBuilt FROM projects WHERE id = ? AND orgId = ?').get(projectId, orgId) as any;
      if (!project) return res.status(404).json({ error: 'Project not found' });

      let completedStages = 0;
      if (project.webhookRegistered) completedStages++;
      if (project.commitsSynced) completedStages++;
      if (project.repoTreeBuilt) completedStages++;
      if (project.intelligenceBuilt) completedStages++;

      const progressPercentage = (completedStages / 4) * 100;

      return res.status(200).json({
        status: project.syncStatus,
        progressPercentage,
        stages: {
          webhook: project.webhookRegistered ? 'complete' : 'pending',
          commits: project.commitsSynced ? 'complete' : 'pending',
          repoTree: project.repoTreeBuilt ? 'complete' : 'pending',
          intelligence: project.intelligenceBuilt ? 'complete' : 'pending'
        }
      });
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Error fetching progress' });
    }
  }

  static async getWorkspaceStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId || !projectId) return res.status(400).json({ error: 'Missing fields' });

      const project = db.prepare('SELECT syncStatus, lastSyncAt, syncError FROM projects WHERE id = ? AND orgId = ?').get(projectId, orgId) as any;
      if (!project) return res.status(404).json({ error: 'Project not found' });

      // Active jobs
      let activeJobsCount = 0;
      try {
         const jobs = db.prepare('SELECT COUNT(*) as count FROM job_queue WHERE payload LIKE ? AND (status = "pending" OR status = "processing" OR status = "locked")').get(`%${projectId}%`) as any;
         activeJobsCount = jobs ? jobs.count : 0;
      } catch(e){
        console.error('[GithubController] Active jobs count failed:', e);
      }

      // AI Activity Count
      let aiActivityCount = 0;
      try {
         // Using task activities, assuming eventBus or something writes to action_logs eventually, or tasks
         const activity = db.prepare('SELECT COUNT(*) as count FROM tasks WHERE projectId = ? AND aiStatus IS NOT NULL').get(projectId) as any;
         aiActivityCount = activity ? activity.count : 0;
      } catch (e){}

      return res.status(200).json({
        syncStatus: project.syncStatus,
        activeJobs: activeJobsCount,
        lastSync: project.lastSyncAt,
        aiActivityCount,
        errors: project.syncError ? [project.syncError] : []
      });
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Error fetching workspace status' });
    }
  }

  static async retrySync(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;
      if (!orgId || !projectId) return res.status(400).json({ error: 'Missing fields' });

      // Reset states
      db.prepare(`UPDATE projects SET syncStatus = 'SYNCING', syncError = NULL WHERE id = ? AND orgId = ?`).run(projectId, orgId);

      import('../services/queue.service.js').then(({ QueueService }) => {
        QueueService.enqueue('SYNC_COMMITS', { projectId, orgId });
        QueueService.enqueue('SYNC_REPO_TREE', { projectId, orgId });
        QueueService.enqueue('BUILD_REPO_INTELLIGENCE', { projectId, orgId });
      });

      return res.status(200).json({ success: true, message: 'Sync retried' });
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Error retrying sync' });
    }
  }

  static async getSyncStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId || !projectId) return res.status(400).json({ error: 'Missing fields' });

      const project = db.prepare('SELECT syncStatus FROM projects WHERE id = ? AND orgId = ?').get(projectId, orgId) as any;
      if (!project) return res.status(404).json({ error: 'Project not found' });

      return res.status(200).json({ syncStatus: project.syncStatus });
    } catch (e: any) {
      return res.status(500).json({ error: e.message || 'Error fetching status' });
    }
  }

  static async connect(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, repoUrl, accessToken } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !repoUrl) return res.status(400).json({ error: 'projectId and repoUrl are required' });

      const result = GithubService.connectRepo(projectId, orgId, repoUrl, accessToken || '');
      return res.status(200).json(result);
    } catch (e: any) {
      console.error('API Error in connect:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async webhook(req: any, res: Response) {
    let projectContext: any = null;
    const { projectId } = req.params;
    try {
      const signature = req.headers['x-hub-signature-256'] as string;
      const event = req.headers['x-github-event'] as string;
      const payload = req.body;

      // Load project and secret
      projectContext = db.prepare('SELECT orgId, webhookSecret FROM projects WHERE id = ?').get(projectId) as any;
      if (!projectContext) {
        console.error(`[Github Webhook] Project ${projectId} not found`);
        return res.status(404).json({ error: 'Project not found' });
      }
      
      AuditService.logEvent({
        projectId,
        orgId: projectContext.orgId,
        eventType: LogEventType.WEBHOOK,
        status: LogStatus.PROCESSING,
        payload: { event, sender: payload.sender?.login }
      });

      // Signature Verification
      if (projectContext.webhookSecret && signature) {
        const hmac = crypto.createHmac('sha256', projectContext.webhookSecret);
        const digest = 'sha256=' + hmac.update(JSON.stringify(payload)).digest('hex');
        if (signature !== digest) {
           console.error(`[Github Webhook] Signature mismatch for project ${projectId}`);
           AuditService.logEvent({
             projectId,
             orgId: projectContext.orgId,
             eventType: LogEventType.WEBHOOK,
             status: LogStatus.FAILURE,
             error: 'Invalid signature'
           });
           return res.status(401).json({ error: 'Invalid signature' });
        }
      }

      console.log(`[Github Webhook] Received ${event} event for project ${projectId}`);
      
      if (event === 'push') {
        const { QueueService } = await import('../services/queue.service.js');
        const { TaskTrackerModule } = await import('../services/taskTrackerModule.js');
        const { RepoIntelligenceService } = await import('../services/repoIntelligence.service.js');
        
        await TaskTrackerModule.handleWebhookEvent(projectId, projectContext.orgId, event, payload);
        
        const commits = payload.commits || [];
        
        for (const commit of commits) {
          await QueueService.enqueue('PROCESS_GITHUB_COMMIT', {
            projectId,
            orgId: projectContext.orgId,
            sha: commit.id,
            message: commit.message,
            author: commit.author?.name || 'unknown'
          }, { orgId: projectContext.orgId, projectId });
        }

        // Trigger Repo Intelligence Update via Event Queue
        const repoUrl = payload.repository?.html_url;
        if (repoUrl) {
          const { QueueService } = await import('../services/queue.service.js');
          await QueueService.enqueue('UPDATE_REPO_INTELLIGENCE', {
            projectId,
            repoUrl,
            orgId: projectContext.orgId
          });
        }
      } else if (event === 'issues') {
        await GithubService.handleIssueWebhook(projectId, projectContext.orgId, payload);
      } else if (event === 'pull_request') {
        const { TaskTrackerModule } = await import('../services/taskTrackerModule.js');
        await TaskTrackerModule.handleWebhookEvent(projectId, projectContext.orgId, event, payload);
        
        // Simple PR handling: match PR body/title to tasks as well
        if (payload.action === 'opened' || payload.action === 'synchronize') {
          const { QueueService } = await import('../services/queue.service.js');
          await QueueService.enqueue('PROCESS_GITHUB_PR', {
            projectId,
            orgId: projectContext.orgId,
            prNumber: payload.pull_request.number,
            title: payload.pull_request.title,
            body: payload.pull_request.body,
            author: payload.pull_request.user.login
          });
        }
      }

      AuditService.logEvent({
        projectId,
        orgId: projectContext.orgId,
        eventType: LogEventType.WEBHOOK,
        status: LogStatus.SUCCESS,
        payload: { event, commitCount: payload.commits?.length }
      });

      UsageService.trackMetric(projectContext.orgId, MetricType.WEBHOOKS_RECEIVED);
      if (payload.commits?.length > 0) {
        UsageService.trackMetric(projectContext.orgId, MetricType.COMMITS_PROCESSED, payload.commits.length);
      }

      return res.status(200).json({ success: true });
    } catch (e: any) {
      console.error('Webhook Error:', e);
      if (projectContext) {
        AuditService.logEvent({
          projectId,
          orgId: projectContext.orgId,
          eventType: LogEventType.WEBHOOK,
          status: LogStatus.FAILURE,
          error: e.message
        });
      }
      return res.status(500).json({ error: 'Internal error' });
    }
  }

  static async sync(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      // Check limits
      try {
        await UsageService.checkLimit(orgId, MetricType.COMMITS_PROCESSED);
      } catch (err: any) {
        return res.status(403).json({ error: err.message });
      }

      // 1. Fetch Commits from Github (updates DB)
      const fetchResult = await GithubService.fetchCommits(projectId, orgId);

      // 2. Get Unprocessed Commits from DB
      const unprocessedCommits = GithubService.getUnprocessedCommits(projectId, orgId) as any[];

      // 3. Enqueue jobs for each unprocessed commit
      const { QueueService } = await import('../services/queue.service.js');
      for (const commit of unprocessedCommits) {
        await QueueService.enqueue('PROCESS_GITHUB_COMMIT', {
          projectId,
          orgId,
          sha: commit.commitSha,
          message: commit.message,
          author: commit.author || 'unknown'
        });
      }

      return res.status(200).json({
        success: true,
        enqueuedCount: unprocessedCommits.length,
        message: `${unprocessedCommits.length} commits enqueued for AI processing.`
      });
    } catch (e: any) {
      console.error('API Error in sync:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async syncIssues(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const result = await GithubService.syncIssues(projectId, orgId);
      return res.json(result);
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  static async processCommit(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, commitSha, message, author, isShadow } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      
      const { TaskMatchingEngine } = await import('../services/ai/matching.service.js');
      const { TaskUpdateService } = await import('../services/taskUpdate.service.js');
      const { ShadowService } = await import('../services/ai/shadow.service.js');

      if (isShadow) {
        await ShadowService.runShadowPipeline(projectId, orgId, commitSha, message);
        return res.json({ success: true, mode: 'shadow' });
      }

      // 1. AI Matching
      const match = await TaskMatchingEngine.processCommit(projectId, orgId, {
        sha: commitSha,
        message,
        author: author || 'unknown'
      });

      if (!match) return res.status(400).json({ error: 'Matching failed' });

      // 2. Atomic Update
      const updateResult = await TaskUpdateService.applyCommitMatch(orgId, projectId, commitSha, match);
      
      // 3. Mark commit processed
      const commit = db.prepare('SELECT id FROM commit_log WHERE commitSha = ? AND projectId = ? AND orgId = ?').get(commitSha, projectId, orgId) as any;
      if (commit) {
        GithubService.markCommitProcessed(commit.id, orgId);
      }

      return res.json({ success: true, updateResult });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }
}
