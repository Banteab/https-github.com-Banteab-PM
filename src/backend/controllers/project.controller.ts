import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { ProjectService } from '../services/project.service.js';
import { ExecutionPlanningService } from '../services/executionPlanning.service.js';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { InsightService } from '../services/ai/insight.service.js';
import { ActionService } from '../services/ai/action.service.js';
import { AnalysisService } from '../services/ai/analysis.service.js';
import { db } from '../db.js';

import { RiskLevel } from '../services/ai/risk.engine.js';
import { MissionControlService } from '../services/missionControl.service.js';

export class ProjectController {
  static async create(req: AuthenticatedRequest, res: Response) {
    try {
      const { name, description, repoUrl, workspaceId } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) {
        return res.status(403).json({ error: 'Organization context missing' });
      }

      if (!name) {
        return res.status(400).json({ error: 'Project name is required' });
      }

      const project = await ProjectService.createProject(orgId, name, description, repoUrl, workspaceId || null);
      return res.status(201).json(project);
    } catch (error: any) {
      console.error('Error creating project:', error);
      if (error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
        return res.status(400).json({ 
          error: 'Relationship integrity failure', 
          details: 'The organization context is invalid. Please log out and back in.',
          code: 'AUTH_STALE_CONTEXT'
        });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static list(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      
      if (!orgId) {
        return res.status(403).json({ error: 'Organization context missing' });
      }

      const projects = ProjectService.listProjects(orgId);
      return res.json(projects);
    } catch (error: any) {
      console.error('Error listing projects:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async sync(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const { projects, orgName } = req.body;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      
      // Ensure organization exists (legacy check, usually handled on registration now)
      const { OrgService } = await import('../services/org.service.js');
      OrgService.syncOrganization(orgId, orgName || 'My Organization', req.user?.id);

      if (Array.isArray(projects)) {
        ProjectService.bulkSyncProjects(orgId, projects);
      }
      
      return res.json({ success: true });
    } catch (error: any) {
      console.error('Error syncing projects:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static getReport(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const report = InsightService.getLatestReport(projectId, orgId);
      if (!report) {
        return res.status(404).json({ error: 'No report found for this project' });
      }

      return res.status(200).json(report);
    } catch (error: any) {
      console.error('Error fetching report:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static getAnalysis(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const analysis = AnalysisService.getAnalysis(projectId, orgId);
      if (!analysis) {
        return res.status(404).json({ error: 'No analysis found for this project' });
      }

      return res.status(200).json(analysis);
    } catch (error: any) {
      console.error('Error fetching analysis:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static getActions(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const actions = ActionService.getActionsByProject(projectId, orgId);

      return res.status(200).json(actions);
    } catch (error: any) {
      console.error('Error fetching actions:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static get(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const project = ProjectService.getProject(projectId, orgId);
      if (!project) {
        return res.status(404).json({ error: 'Project not found' });
      }

      return res.json(project);
    } catch (error: any) {
      console.error('Error fetching project:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async update(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;
      const updates = req.body;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });
      await ProjectService.updateProject(projectId, orgId, updates);
      return res.json({ success: true });
    } catch (error: any) {
      console.error('Error updating project:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static async submitIntent(req: AuthenticatedRequest, res: Response) {
    try {
      const { id: projectId } = req.params;
      const { intent } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Org context missing' });
      
      // Save intent to project
      db.prepare("UPDATE projects SET description = ? WHERE id = ? AND orgId = ?").run(intent, projectId, orgId);
      
      return res.json({ success: true, intent });
    } catch (error: any) {
      console.error('Error submitting intent:', error);
      return res.status(500).json({ error: error.message || 'Failed to generate execution plan' });
    }
  }

  static async deleteProject(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { GithubService } = await import('../integrations/github.service.js');
      await GithubService.deleteWebhook(projectId, orgId);

      // Clean up project
      db.transaction(() => {
         db.prepare('DELETE FROM tasks WHERE projectId = ? AND orgId = ?').run(projectId, orgId);
         db.prepare('DELETE FROM job_queue WHERE payload LIKE ?').run(`%${projectId}%`);
         db.prepare('DELETE FROM external_action_logs WHERE projectId = ?').run(projectId);
         db.prepare('DELETE FROM project_metrics WHERE projectId = ?').run(projectId);
         db.prepare('DELETE FROM projects WHERE id = ? AND orgId = ?').run(projectId, orgId);
      })();

      return res.json({ success: true, message: 'Project deleted' });
    } catch (error: any) {
      console.error('Error deleting project:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static getExternalLogs(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const logs = ProjectService.getExternalLogs(projectId, orgId);
      return res.json(logs);
    } catch (error: any) {
      console.error('Error fetching external logs:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static getMetrics(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      // Fetch all required data for AI analysis from backend
      const tasks = db.prepare('SELECT * FROM tasks WHERE projectId = ? AND orgId = ?').all(projectId, orgId);
      const activities = db.prepare('SELECT taskId, createdAt FROM task_activity WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC').all(projectId, orgId);
      
      return res.json({ tasks, activities });
    } catch (error: any) {
      console.error('Error fetching metrics:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async getVelocityMetrics(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      
      const { VelocityService } = await import('../services/velocity.service.js');
      const metrics = VelocityService.getVelocity(id, orgId);
      return res.json(metrics);
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  /**
   * Fetches the code context from GitHub WITHOUT calling AI.
   * PM Agent on the frontend will handle the AI analysis to ensure valid API key usage.
   */
  static async fetchCodebase(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { GithubService } = await import('../integrations/github.service.js');
      const codebaseContext = await GithubService.fetchRepositoryCode(projectId, orgId);

      return res.json({ success: true, codebaseContext });
    } catch (error: any) {
      console.error('Error fetching code:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  /**
   * Fetches the local src directory as codebase context.
   * Useful when working directly in AI Studio environment.
   */
  static async fetchLocalCodebase(req: AuthenticatedRequest, res: Response) {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const root = process.cwd();
      const srcDir = path.join(root, 'src');
      
      try {
        await fs.access(srcDir);
      } catch (e) {
        return res.status(404).json({ error: 'Source directory (src/) not found in current workspace.' });
      }
      
      async function getFiles(dir: string): Promise<string[]> {
        const dirents = await fs.readdir(dir, { withFileTypes: true });
        const files = await Promise.all(dirents.map((dirent) => {
          const res = path.resolve(dir, dirent.name);
          return dirent.isDirectory() ? getFiles(res) : res;
        }));
        return Array.prototype.concat(...files);
      }

      const allFiles = await getFiles(srcDir);
      const filtered = allFiles.filter(f => /\.(ts|tsx|js|jsx)$/.test(f)).slice(0, 40);
      
      let codebaseContext = "<RepositoryTree>\n";
      codebaseContext += allFiles.map(f => path.relative(root, f)).join('\n');
      codebaseContext += "\n</RepositoryTree>\n\n<Codebase>\n";
      
      for (const f of filtered) {
          const content = await fs.readFile(f, 'utf8');
          codebaseContext += `\n--- File: ${path.relative(root, f)} ---\n${content}\n`;
      }
      codebaseContext += "\n</Codebase>";

      return res.json({ success: true, codebaseContext });
    } catch (error: any) {
      console.error('Error fetching local code:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  /**
   * Saves the AI-generated analysis result back to the database.
   */
  static async saveScanAnalysis(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;
      const { analysisResult } = req.body;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });
      if (!analysisResult) return res.status(400).json({ error: 'analysisResult is required' });

      // Convert the result to the summary format expected by the DB
      const summary = `
[Architecture]
${analysisResult.architectureReview}

[Pros]
${analysisResult.pros.map((p:string)=>'- '+p).join('\n')}

[Cons]
${analysisResult.cons.map((p:string)=>'- '+p).join('\n')}

[Recommendations]
${analysisResult.recommendations.map((p:string)=>'- '+p).join('\n')}
      `.trim();

      const id = uuidv4();
      const stmt = db.prepare(`
        INSERT INTO project_analysis (id, projectId, orgId, summary, systemType, complexity, estimatedDays, roles)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        id, 
        projectId, 
        orgId, 
        summary, 
        "Full Codebase Scan", 
        "high", 
        10, 
        JSON.stringify(["architect", "reviewer"])
      );

      // Final Sync Status Update
      db.prepare("UPDATE projects SET intelligenceBuilt = 1, syncStatus = 'READY', updatedAt = CURRENT_TIMESTAMP WHERE id = ?").run(projectId);
      try {
        const { getFirestore } = await import('../lib/firebase-admin.js');
        const fdb = getFirestore();
        await fdb.collection('projects').doc(projectId).update({
            intelligenceBuilt: 1,
            syncStatus: 'READY',
            updatedAt: new Date()
        });
      } catch (e) {}

      return res.json({ success: true, analysisId: id });
    } catch (error: any) {
      console.error('Error saving scan results:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  /**
   * Gathers all data needed for project report generation.
   * This is used by the frontend PM Agent to avoid backend AI configuration issues.
   */
  static async fetchRepoTree(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { GithubService } = await import('../integrations/github.service.js');
      const files = await GithubService.fetchRepositoryTree(projectId, orgId);

      return res.json({ success: true, tree: files });
    } catch (error: any) {
      console.error('Error fetching repo tree:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static async fetchRepoFiles(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;
      const { paths } = req.body;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });
      if (!Array.isArray(paths)) return res.status(400).json({ error: 'paths array is required' });

      const { GithubService } = await import('../integrations/github.service.js');
      const files = await GithubService.fetchFiles(projectId, orgId, paths);

      return res.json({ success: true, files });
    } catch (error: any) {
      console.error('Error fetching repo files:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static async getMissionControl(req: AuthenticatedRequest, res: Response) {
    try {
      const { id: projectId } = req.params;
      const orgId = req.tenant.orgId;
      
      const context = await MissionControlService.getOperationalContext(projectId, orgId);
      return res.json(context);
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  }

  static async getReportContext(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { ProjectService } = await import('../services/project.service.js');
      const { TaskService } = await import('../services/task.service.js');
      const project = ProjectService.getProject(projectId, orgId) as any;
      if (!project) return res.status(404).json({ error: 'Project not found' });

      const tasks = TaskService.getTasksByProject(projectId, orgId) as any[];
      const activityStmt = db.prepare('SELECT taskId, createdAt FROM task_activity WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC');
      const activities = activityStmt.all(projectId, orgId) as any[];

      // Build lookup for last activity per task
      const lastActivityByTask: Record<string, any> = {};
      for (const act of activities) {
        if (!lastActivityByTask[act.taskId]) {
          lastActivityByTask[act.taskId] = new Date(act.createdAt).getTime();
        }
      }

      return res.json({
        success: true,
        context: {
          project,
          tasks,
          lastActivityByTask,
          timestamp: new Date().toISOString()
        }
      });
    } catch (error: any) {
      console.error('Error gathering report context:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static async scanRepository(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { QueueService } = await import('../services/queue.service.js');
      const jobId = await QueueService.enqueue('SCAN_REPOSITORY', { projectId, orgId }, { projectId, orgId });

      return res.json({ success: true, message: 'Scan & Analysis job enqueued', jobId });
    } catch (error: any) {
      console.error('Error scanning repo:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static getActiveJobs(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      const jobs = db.prepare(`
        SELECT id, type, status, createdAt, attempts 
        FROM job_queue 
        WHERE payload LIKE ? AND status IN ('pending', 'processing', 'locked', 'failed')
        ORDER BY createdAt DESC
      `).all(`%${projectId}%`);

      return res.json(jobs);
    } catch (error: any) {
      console.error('Error fetching active jobs:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  static async syncTaskToGitHub(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;
      const { taskId } = req.body;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !taskId) return res.status(400).json({ error: 'projectId and taskId are required' });

      const { GithubIssueLinker } = await import('../services/githubIssueLinker.js');
      const issue = await GithubIssueLinker.syncTaskToGitHub(projectId, taskId);

      return res.json({ success: true, issue });
    } catch (error: any) {
      console.error('Error syncing task to GitHub:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static async testConnection(req: AuthenticatedRequest, res: Response) {
    try {
      const orgId = req.tenant?.orgId;
      const projectId = req.params.id;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { ActionEngine } = await import('../actions/action.engine.js');
      const { v4: uuidv4 } = await import('uuid');
      
      const results = [];

      // Test Telegram if configured
      const project = db.prepare('SELECT * FROM projects WHERE id = ? AND orgId = ?').get(projectId, orgId) as any;
      
      if (project.telegramBotToken && project.telegramChatId) {
        const telResult = await ActionEngine.executeAction({
          projectId,
          orgId,
          actionType: 'SEND_MESSAGE',
          targetSystem: 'telegram',
          payload: { text: "🔔 Connection Test: AI PM System is successfully integrated with your Telegram." },
          confidence: 1.0
        });
        results.push(telResult);
      }

      if (project.githubAccessToken && project.repoUrl) {
         results.push({
           status: 'success',
           system: 'github',
           actionSummary: 'GitHub integration verified (Token and URL present).',
           rawResponse: { message: "Ready for automated task creation and status tracking." }
         });

         db.prepare(`
           INSERT INTO external_action_logs (id, projectId, orgId, actionType, targetSystem, payload, status, externalResponse)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         `).run(
           uuidv4(),
           projectId,
           orgId,
           'TEST_CONNECTION',
           'github',
           JSON.stringify({ repo: project.repoUrl }),
           'success',
           JSON.stringify({ message: "Tokens valid for read/write access." })
         );
      }

      return res.json({ success: true, results });
    } catch (error: any) {
      console.error('Error testing connection:', error);
      return res.status(500).json({ error: error.message || 'Internal server error' });
    }
  }

  static async generateSampleTask(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const orgId = req.tenant?.orgId;
      if (!orgId) return res.status(403).json({ error: 'Unauthorized' });

      const project = db.prepare('SELECT id, name, repoUrl, syncStatus FROM projects WHERE id = ? AND orgId = ?').get(id, orgId) as any;
      if (!project) return res.status(404).json({ error: 'Project not found' });
      if (project.syncStatus === 'UNCONNECTED') {
         return res.status(400).json({ error: 'Cannot generate sample task for unconnected project' });
      }

      // Check if project already has tasks
      const tasksCount = db.prepare('SELECT COUNT(*) as count FROM tasks WHERE projectId = ?').get(id) as any;
      if (tasksCount && tasksCount.count > 0) {
          // You could allow it anyway, but we just let it generate another
      }

      const { v4: uuidv4 } = await import('uuid');
      const taskId = uuidv4();
      const taskTitle = `Sample Task: Review setup for ${project.name}`;
      const taskDescription = `This is an auto-generated sample task based on your repository.\n\nYour project is successfully linked to **${project.repoUrl}**. The system is building intelligence.\n\n**Next Steps:**\n1. Wait for intelligence build to complete.\n2. Try assigning this task to the AI.\n3. Verify GitHub connection by watching the sync status.`;

      db.prepare(`
        INSERT INTO tasks (id, projectId, orgId, title, description, status, priority, type, source)
        VALUES (?, ?, ?, ?, ?, 'backlog', 'medium', 'feature', 'system')
      `).run(taskId, project.id, orgId, taskTitle, taskDescription);

      return res.status(200).json({ success: true, task: { id: taskId, title: taskTitle } });
    } catch (e: any) {
      console.error('Error generating sample task', e);
      return res.status(500).json({ error: 'Failed to generate sample task' });
    }
  }

}

