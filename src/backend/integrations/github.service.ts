import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import { ProjectService } from '../services/project.service.js';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

export class GithubService {
  static async getAppJwt(): Promise<string> {
    const appId = process.env.GITHUB_APP_ID;
    let privateKey = process.env.GITHUB_APP_PRIVATE_KEY;
    if (!appId || !privateKey) {
      throw new Error("GitHub App credentials not configured");
    }
    // Handle multiline private key appropriately
    if (!privateKey.includes('-----BEGIN RSA PRIVATE KEY-----')) {
        privateKey = privateKey.replace(/\\n/g, '\n');
    }
    
    const payload = {
      iat: Math.floor(Date.now() / 1000) - 60, // 60 seconds in the past
      exp: Math.floor(Date.now() / 1000) + (10 * 60), // 10 minutes in the future
      iss: appId
    };
    
    return jwt.sign(payload, privateKey, { algorithm: 'RS256' });
  }

  static async getInstallationAccessToken(installationId: string): Promise<string> {
    const appJwt = await this.getAppJwt();
    const response = await fetch(`https://api.github.com/app/installations/${installationId}/access_tokens`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${appJwt}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AI-PM-System'
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to generate installation token: ${response.statusText}`);
    }

    const data = await response.json();
    return data.token;
  }

  static async getRepos(orgId: string, workspaceId: string): Promise<any[]> {
    const dbFirestore = (await import('../lib/firebase-admin.js')).getFirestore();
    const integrationDoc = await dbFirestore.collection('github_integrations').doc(workspaceId).get();
    
    if (!integrationDoc.exists) {
      throw new Error("GitHub App not connected for this workspace");
    }

    const { installationId } = integrationDoc.data()!;
    const token = await this.getInstallationAccessToken(installationId);

    const response = await fetch('https://api.github.com/installation/repositories', {
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AI-PM-System'
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch repositories: ${response.statusText}`);
    }

    const data = await response.json();
    return data.repositories.map((repo: any) => ({
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      url: repo.html_url,
      private: repo.private,
      defaultBranch: repo.default_branch,
      installationId
    }));
  }

  static async verifyWebhookHealth(projectId: string, orgId: string): Promise<boolean> {
    const project = db.prepare('SELECT repoUrl, webhookId, githubInstallationId, githubAccessToken FROM projects WHERE id = ? AND orgId = ?').get(projectId, orgId) as any;
    if (!project || !project.webhookId) return false;

    let token = project.githubAccessToken;
    if (!token && project.githubInstallationId) {
       token = await this.getInstallationAccessToken(project.githubInstallationId);
    }
    if (!token) return false;

    const urlParts = project.repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();

    if (!owner || !repo) return false;

    try {
      const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/hooks/${project.webhookId}`, {
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'AI-PM-System'
        }
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  static async deleteWebhook(projectId: string, orgId: string) {
    const project = db.prepare('SELECT repoUrl, webhookId, githubInstallationId, githubAccessToken FROM projects WHERE id = ? AND orgId = ?').get(projectId, orgId) as any;
    if (!project || !project.webhookId) return; // Nothing to delete

    let token = project.githubAccessToken;
    if (!token && project.githubInstallationId) {
       token = await this.getInstallationAccessToken(project.githubInstallationId);
    }
    if (!token) return;

    const urlParts = project.repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();

    if (owner && repo) {
       try {
         await fetch(`https://api.github.com/repos/${owner}/${repo}/hooks/${project.webhookId}`, {
           method: 'DELETE',
           headers: {
             'Authorization': `token ${token}`,
             'Accept': 'application/vnd.github.v3+json',
             'User-Agent': 'AI-PM-System'
           }
         });
       } catch (e) {
         console.error('Error deleting webhook:', e);
       }
    }
  }

  static async linkRepoAndSetupWebhook(projectId: string, orgId: string, repoUrl: string, installationId?: string) {
    let token = '';
    if (installationId) {
       token = await this.getInstallationAccessToken(installationId);
    } // otherwise fallback to patient PAT or org token

    const webhookSecret = crypto.randomBytes(32).toString('hex');
    const { APP_URL } = process.env;

    const urlParts = repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();

    if (!owner || !repo) {
       throw new Error("Invalid GitHub repository URL format");
    }

    let webhookId = null;

    if (token && APP_URL) {
      try {
        const webhookUrl = `${APP_URL}/api/github/webhook/${projectId}`;
        
        // 1. Fetch existing webhooks to prevent duplicates
        const getUrl = `https://api.github.com/repos/${owner}/${repo}/hooks`;
        const existingHooksRes = await fetch(getUrl, {
          headers: {
            'Authorization': `token ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'AI-PM-System'
          }
        });
        
        if (existingHooksRes.ok) {
           const existingHooks = await existingHooksRes.json();
           for (const hook of existingHooks) {
             if (hook.config && hook.config.url === webhookUrl) {
                // Delete duplicate
                await fetch(`https://api.github.com/repos/${owner}/${repo}/hooks/${hook.id}`, {
                  method: 'DELETE',
                  headers: {
                    'Authorization': `token ${token}`,
                    'Accept': 'application/vnd.github.v3+json',
                    'User-Agent': 'AI-PM-System'
                  }
                });
             }
           }
        }
        
        // 2. Create the new webhook
        const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/hooks`, {
          method: 'POST',
          headers: {
            'Authorization': `token ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'AI-PM-System'
          },
          body: JSON.stringify({
            name: 'web',
            active: true,
            events: ['push', 'issues', 'pull_request'],
            config: {
              url: webhookUrl,
              content_type: 'json',
              secret: webhookSecret,
              insecure_ssl: '0'
            }
          })
        });

        if (response.ok) {
           const data = await response.json();
           webhookId = data.id;
        } else {
           console.error('Failed to create webhook:', await response.text());
        }
      } catch (e) {
         console.error('Error creating webhook:', e);
      }
    }

    const isWebhookRegistered = webhookId ? 1 : 0;

    const stmt = db.prepare(`
      UPDATE projects 
      SET repoUrl = ?, 
          githubInstallationId = ?, 
          syncStatus = 'SYNCING', 
          webhookSecret = ?, 
          webhookId = ?, 
          webhookRegistered = ?,
          commitsSynced = 0,
          repoTreeBuilt = 0,
          intelligenceBuilt = 0,
          syncError = NULL,
          updatedAt = CURRENT_TIMESTAMP
      WHERE id = ? AND orgId = ?
    `);
    
    const result = stmt.run(repoUrl, installationId || null, webhookSecret, webhookId, isWebhookRegistered, projectId, orgId);
    
    if (result.changes === 0) {
      throw new Error("Project not found or access denied.");
    }

    return { success: true };
  }

  static connectRepo(projectId: string, orgId: string, repoUrl: string, accessToken: string) {
    const stmt = db.prepare(`
      UPDATE projects 
      SET repoUrl = ?, githubAccessToken = ?, updatedAt = CURRENT_TIMESTAMP
      WHERE id = ? AND orgId = ?
    `);
    
    const result = stmt.run(repoUrl, accessToken, projectId, orgId);
    
    if (result.changes === 0) {
      throw new Error("Project not found or you don't have access.");
    }
    
    return { success: true, message: "Repository connected" };
  }

  static async fetchCommits(projectId: string, orgId: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");
    if (!project.repoUrl) throw new Error("Project has no connected repository");

    // Extract owner and repo from URL (e.g. https://github.com/owner/repo)
    const urlParts = project.repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();
    
    if (!owner || !repo) {
      console.error(`Invalid Repository URL context: ${project.repoUrl}`);
      throw new Error("Invalid GitHub repository URL format. Expected 'https://github.com/owner/repo'");
    }
    
    const token = await this.getProjectToken(projectId, orgId);
    const headers: Record<string, string> = {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AI-PM-System'
    };

    const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits?per_page=30`, { headers });
    
    if (!response.ok) {
      throw new Error(`GitHub API error: ${response.statusText}`);
    }
    
    const commits = await response.json();
    
    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO commit_log (id, projectId, orgId, commitSha, message, author, timestamp, processed)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `);

    let newCommitsCount = 0;
    
    const saveMany = db.transaction((commitList: any[]) => {
      for (const c of commitList) {
        const id = uuidv4();
        const sha = c.sha;
        const message = c.commit.message;
        const author = c.commit.author.name;
        const timestamp = c.commit.author.date;
        
        const result = insertStmt.run(id, projectId, orgId, sha, message, author, timestamp);
        if (result.changes > 0) {
          newCommitsCount++;
        }
      }
    });
    
    saveMany(commits);
    
    return { success: true, newCommitsCount };
  }

  static async getProjectToken(projectId: string, orgId: string): Promise<string> {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");

    // 1. Try Installation Token (GitHub App)
    if (project.githubInstallationId) {
      try {
        return await this.getInstallationAccessToken(project.githubInstallationId);
      } catch (e) {
        console.error(`[GitHub] Failed to get token for installation ${project.githubInstallationId}:`, e);
      }
    }

    // 2. Try Project-specific PAT
    if (project.githubAccessToken) {
      return project.githubAccessToken;
    }

    // 3. Try Organization-level PAT fallback
    const { SecretService } = await import('../services/secret.service.js');
    const orgToken = await SecretService.getSecret(orgId, 'github', 'access_token');
    if (orgToken) {
      return orgToken;
    }

    // 4. Try User-level fallback (any user in the org with a token)
    const userWithToken = db.prepare('SELECT githubAccessToken FROM users WHERE orgId = ? AND githubAccessToken IS NOT NULL LIMIT 1').get(orgId) as { githubAccessToken: string };
    if (userWithToken?.githubAccessToken) {
        return userWithToken.githubAccessToken;
    }

    throw new Error("No GitHub authentication found (App Installation, Project PAT, or Organizational PAT missing)");
  }

  static async fetchRepositoryTree(projectId: string, orgId: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");
    if (!project.repoUrl) throw new Error("Project has no connected repository");

    const urlParts = project.repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();
    
    if (!owner || !repo) {
      throw new Error("Invalid GitHub repository URL format");
    }

    const token = await this.getProjectToken(projectId, orgId);
    const headers: Record<string, string> = {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AI-PM-System'
    };

    try {
      const repoInfoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
      if (!repoInfoRes.ok) {
        const errorText = await repoInfoRes.text();
        console.error(`[GitHub Service] Repo Info Fetch Failed: Status ${repoInfoRes.status}, Body: ${errorText}`);
        throw new Error(`Failed to fetch repo info (Status: ${repoInfoRes.status}). Verify repository URL and access token.`);
      }
      const repoInfo = await repoInfoRes.json();
      const defaultBranch = repoInfo.default_branch;

      const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`, { headers });
      if (!treeRes.ok) throw new Error(`Failed to fetch file tree (Status: ${treeRes.status})`);
      const treeData = await treeRes.json();

      const files = treeData.tree.filter((t: any) => t.type === 'blob').map((t: any) => t.path);
      return files;
    } catch (e: any) {
      throw new Error("Unable to fetch repository tree: " + e.message);
    }
  }

  static async fetchFiles(projectId: string, orgId: string, paths: string[]) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");
    if (!project.repoUrl) throw new Error("Project has no connected repository");

    const urlParts = project.repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();
    
    if (!owner || !repo) {
      throw new Error("Invalid GitHub repository URL format");
    }

    const token = await this.getProjectToken(projectId, orgId);
    const headers: Record<string, string> = {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AI-PM-System'
    };

    try {
      const result: { path: string, content: string }[] = [];
      for (const path of paths) {
         try {
           const fileRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${path}`, { headers });
           if (fileRes.ok) {
             const fileData = await fileRes.json();
             const content = Buffer.from(fileData.content, 'base64').toString('utf8');
             result.push({ path, content });
           }
         } catch (e) {}
      }
      return result;
    } catch (e: any) {
      throw new Error("Unable to fetch files: " + e.message);
    }
  }

  static async fetchRepositoryCode(projectId: string, orgId: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");

    if (project.githubAccessToken === 'sandbox_access_token' || project.repoUrl?.includes('sandbox/')) {
       console.log('[GithubService] Sandbox project detected. Returning simulated codebase context.');
       return `
PROJECT STRUCTURE AND KEY MODULES:
- package.json
- src/main.tsx
- src/App.tsx
- src/backend/server.ts
- src/backend/routes/auth.routes.ts
- src/backend/services/ai/taskGenerator.service.ts

REPRESENTATIVE CODE SAMPLES:

// file: src/backend/server.ts
import express from 'express';
import { createServer as createViteServer } from 'vite';
const app = express();
app.use(express.json());

// file: src/backend/routes/auth.routes.ts
router.get('/github/login', (req, res) => {
  // github login flow
});

// file: src/backend/controllers/workspace.controller.ts
export class WorkspaceController {
  static getContext(req, res) {
    return res.json({ status: 'ACTIVE' });
  }
}
       `;
    }

    if (!project.repoUrl) throw new Error("Project has no connected repository");

    const urlParts = project.repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();
    
    if (!owner || !repo) {
      console.error(`Invalid Repository URL context for code fetch: ${project.repoUrl}`);
      throw new Error("Invalid GitHub repository URL format for code fetch");
    }
    
    const token = await this.getProjectToken(projectId, orgId);
    const headers: Record<string, string> = {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AI-PM-System'
    };

    try {
      // Fetch default branch
      const repoInfoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
      if (!repoInfoRes.ok) {
        const errorText = await repoInfoRes.text();
        console.error(`GitHub API Error (${repoInfoRes.status}): ${errorText}`);
        if (repoInfoRes.status === 404) {
          throw new Error(`Repository not found (${owner}/${repo}). If this is a private repository, ensure you have connected your GitHub account via Settings -> Organization Settings with the correct access token.`);
        }
        throw new Error(`Failed to fetch repo info (Status: ${repoInfoRes.status} ${repoInfoRes.statusText})`);
      }
      const repoInfo = await repoInfoRes.json();
      const defaultBranch = repoInfo.default_branch;

      // Fetch file tree
      const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`, { headers });
      if (!treeRes.ok) {
        throw new Error(`Failed to fetch file tree (Status: ${treeRes.status} ${treeRes.statusText})`);
      }
      const treeData = await treeRes.json();

      const files = treeData.tree.filter((t: any) => t.type === 'blob');
      
      // Select important files to fetch content to simulate complete analysis (avoiding massive token blowups)
      const importantExtensions = ['.ts', '.tsx', '.md', '.json', '.js', '.jsx'];
      const maxFilesToFetch = 15;
      const selectedFiles = files.filter((f: any) => importantExtensions.some(ext => f.path.endsWith(ext))).slice(0, maxFilesToFetch);

      let aggregatedCode = `<RepositoryTree>\n${files.map((f:any)=>f.path).join('\n')}\n</RepositoryTree>\n\n<Codebase>\n`;

      for (const file of selectedFiles) {
         try {
           const fileRes = await fetch(file.url, { headers });
           const fileData = await fileRes.json();
           const content = Buffer.from(fileData.content, 'base64').toString('utf8');
           aggregatedCode += `\n--- File: ${file.path} ---\n${content}\n`;
         } catch (e) {
           console.log(`Failed to fetch ${file.path}`);
         }
      }
      aggregatedCode += `\n</Codebase>\n`;

      // Progress Update & Save Context
      db.prepare('UPDATE projects SET repoTreeBuilt = 1, codebaseContext = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?').run(aggregatedCode, projectId);
      try {
        const { getFirestore } = await import('../lib/firebase-admin.js');
        const fdb = getFirestore();
        await fdb.collection('projects').doc(projectId).update({
            repoTreeBuilt: 1,
            codebaseContextBuilt: 1,
            updatedAt: new Date()
        });
      } catch (e) {}

      return aggregatedCode;
    } catch (e: any) {
      console.error(e);
      throw new Error("Unable to fetch repository code: " + e.message);
    }
  }

  static simulatedCommit(projectId: string, orgId: string, message: string, author: string, timestamp: string) {
    const id = uuidv4();
    const sha = uuidv4().replace(/-/g, '');
    
    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO commit_log (id, projectId, orgId, commitSha, message, author, timestamp, processed)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `);
    
    const result = insertStmt.run(id, projectId, orgId, sha, message, author, timestamp);
    return { success: result.changes > 0, id };
  }

  static getUnprocessedCommits(projectId: string, orgId: string) {
    const stmt = db.prepare(`
      SELECT * FROM commit_log 
      WHERE projectId = ? AND orgId = ? AND processed = 0
      ORDER BY timestamp ASC
    `);
    return stmt.all(projectId, orgId);
  }

  static markCommitProcessed(id: string, orgId: string) {
    const stmt = db.prepare(`
      UPDATE commit_log SET processed = 1 WHERE id = ? AND orgId = ?
    `);
    stmt.run(id, orgId);
  }

  static async syncIssues(projectId: string, orgId: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project || !project.repoUrl || !project.githubAccessToken) {
      return { success: false, message: "Missing GitHub configuration" };
    }

    const { GithubAdapter } = await import('./github.adapter.js');
    const adapter = new GithubAdapter(project.githubAccessToken, project.repoUrl);
    
    const issues = await adapter.listIssues();
    let syncedCount = 0;
    const syncedIssues: any[] = [];

    for (const issue of issues) {
      if (issue.pull_request) continue; // Skip PRs for now if they are mixed in issues list

      const issueData = {
        title: issue.title,
        description: issue.body || '',
        status: issue.state === 'closed' ? 'completed' : 'active',
        githubIssueId: issue.id.toString(),
        githubIssueNumber: issue.number
      };
      syncedIssues.push(issueData);

      // Try to find existing task by githubIssueId
      const existingTask = db.prepare('SELECT id FROM tasks WHERE githubIssueId = ? AND projectId = ? AND orgId = ?')
        .get(issue.id.toString(), projectId, orgId) as any;

      if (existingTask) {
        // Update existing task
        db.prepare(`
          UPDATE tasks SET 
            title = ?, 
            description = ?, 
            status = ?, 
            updatedAt = CURRENT_TIMESTAMP 
          WHERE id = ?
        `).run(
          issueData.title,
          issueData.description,
          issueData.status,
          existingTask.id
        );
      } else {
        // Create new task
        const taskId = uuidv4();
        db.prepare(`
          INSERT INTO tasks (id, projectId, orgId, title, description, status, githubIssueId, githubIssueNumber)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          taskId,
          projectId,
          orgId,
          issueData.title,
          issueData.description,
          issueData.status,
          issueData.githubIssueId,
          issueData.githubIssueNumber
        );
      }
      syncedCount++;
    }

    return { success: true, syncedCount, issues: syncedIssues };
  }

  static async handleIssueWebhook(projectId: string, orgId: string, payload: any) {
    const { action, issue } = payload;
    
    if (action === 'opened' || action === 'reopened' || action === 'edited') {
      const existingTask = db.prepare('SELECT id FROM tasks WHERE githubIssueId = ? AND projectId = ? AND orgId = ?')
        .get(issue.id.toString(), projectId, orgId) as any;

      if (existingTask) {
        db.prepare(`
          UPDATE tasks SET 
            title = ?, 
            description = ?, 
            status = ?, 
            updatedAt = CURRENT_TIMESTAMP 
          WHERE id = ?
        `).run(
          issue.title,
          issue.body || '',
          issue.state === 'closed' ? 'completed' : 'active',
          existingTask.id
        );
      } else {
        const taskId = uuidv4();
        db.prepare(`
          INSERT INTO tasks (id, projectId, orgId, title, description, status, githubIssueId, githubIssueNumber)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          taskId,
          projectId,
          orgId,
          issue.title,
          issue.body || '',
          issue.state === 'closed' ? 'completed' : 'active',
          issue.id.toString(),
          issue.number
        );
      }
    } else if (action === 'closed') {
      db.prepare(`
        UPDATE tasks SET status = 'completed', updatedAt = CURRENT_TIMESTAMP 
        WHERE githubIssueId = ? AND projectId = ? AND orgId = ?
      `).run(issue.id.toString(), projectId, orgId);
    } else if (action === 'deleted') {
      db.prepare(`
        DELETE FROM tasks WHERE githubIssueId = ? AND projectId = ? AND orgId = ?
      `).run(issue.id.toString(), projectId, orgId);
    }
  }

  static async fetchPRDiff(projectId: string, orgId: string, prNumber: number) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");
    if (!project.repoUrl) throw new Error("Project has no connected repository");

    const urlParts = project.repoUrl.replace(/\/$/, '').replace(/\.git$/, '').split('/');
    const repo = urlParts.pop();
    const owner = urlParts.pop();
    
    if (!owner || !repo) throw new Error("Invalid GitHub repository URL format");
    
    const headers: Record<string, string> = {
      'Accept': 'application/vnd.github.v3.diff',
      'User-Agent': 'AI-PM-System'
    };
    
    if (project.githubAccessToken) {
      headers['Authorization'] = `token ${project.githubAccessToken}`;
    } else {
      const { SecretService } = await import('../services/secret.service.js');
      const orgToken = await SecretService.getSecret(orgId, 'github', 'access_token');
      if (orgToken) {
        headers['Authorization'] = `token ${orgToken}`;
      }
    }

    try {
      const response = await fetch(`https://api.github.com/repos/${owner}/${repo}/pulls/${prNumber}`, { headers });
      if (!response.ok) throw new Error(`Draft PR Failed (Status: ${response.status})`);
      return await response.text(); // Diff content
    } catch (e: any) {
      throw new Error(`Unable to fetch PR diff: ${e.message}`);
    }
  }

  static async pushTaskToGithub(projectId: string, orgId: string, taskId: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND projectId = ? AND orgId = ?').get(taskId, projectId, orgId) as any;
    
    if (!project || !task || !project.repoUrl) {
      throw new Error("Missing configuration or task not found");
    }

    const token = await this.getProjectToken(projectId, orgId);

    const { GithubAdapter } = await import('./github.adapter.js');
    const adapter = new GithubAdapter(token, project.repoUrl);

    try {
      if (task.githubIssueNumber) {
        // Update existing issue
        await adapter.updateIssue(task.githubIssueNumber, task.status === 'completed' ? 'closed' : 'open');
      } else {
        // Create new issue
        const issue = await adapter.createIssue(task.title, task.description || '');
        db.prepare('UPDATE tasks SET githubIssueId = ?, githubIssueNumber = ? WHERE id = ?')
          .run(issue.id.toString(), issue.number, taskId);
          
        db.prepare(`
          INSERT INTO external_action_logs (id, projectId, orgId, actionId, service, endpoint, payload, responseCode, error)
          VALUES (?, ?, ?, ?, 'github', 'POST /issues', ?, 201, NULL)
        `).run(require('uuid').v4(), projectId, orgId, taskId, JSON.stringify({ title: task.title }));
      }
    } catch (e: any) {
       db.prepare(`
          INSERT INTO external_action_logs (id, projectId, orgId, actionId, service, endpoint, payload, responseCode, error)
          VALUES (?, ?, ?, ?, 'github', 'POST /issues', ?, 500, ?)
       `).run(require('uuid').v4(), projectId, orgId, taskId, JSON.stringify({ title: task.title }), e.message);
       throw e;
    }
  }
}
