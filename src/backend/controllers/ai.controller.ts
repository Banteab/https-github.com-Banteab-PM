import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { AnalysisService } from '../services/ai/analysis.service.js';
import { TaskGeneratorService } from '../services/ai/taskGenerator.service.js';
import { InsightService } from '../services/ai/insight.service.js';
import { ActionService } from '../services/ai/action.service.js';
import { NotificationService } from '../services/notification.service.js';

export class AiController {
  static async analyzeProject(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;
      
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      // Run AI analysis logic
      const analysis = await AnalysisService.analyzeProject(projectId, orgId);
      
      return res.status(200).json(analysis);
    } catch (e: any) {
      console.error('API Error in analyzeProject:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async saveAnalysis(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, analysisData } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !analysisData) return res.status(400).json({ error: 'projectId and analysisData are required' });

      const id = AnalysisService.saveManualAnalysis(projectId, orgId, analysisData);
      
      return res.status(200).json({ id, ...analysisData });
    } catch (e: any) {
      console.error('API Error in saveAnalysis:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async generateTasks(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;
      
      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      // Run AI task generation
      const tasks = await TaskGeneratorService.generateTasks(projectId, orgId);
      
      return res.status(200).json(tasks);
    } catch (e: any) {
      console.error('API Error in generateTasks:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async saveTasks(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, tasks } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !tasks) return res.status(400).json({ error: 'projectId and tasks are required' });

      // Save the tasks using the data generated on frontend
      TaskGeneratorService.saveManualTasks(projectId, orgId, tasks);
      
      // Trigger notification
      try {
        await NotificationService.sendDailySummary(projectId, orgId, `Generated ${tasks.length} tasks for the project.`);
      } catch (e) {
        console.error("Failed to send notification for saved tasks", e);
      }

      return res.status(200).json({ success: true, count: tasks.length });
    } catch (e: any) {
      console.error('API Error in saveTasks:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async generateReport(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const report = await InsightService.generateProjectInsights(projectId, orgId);
      
      return res.status(200).json(report);
    } catch (e: any) {
      console.error('API Error in generateReport:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async saveReport(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, reportData } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !reportData) return res.status(400).json({ error: 'projectId and reportData are required' });

      // Save the report using the data generated on frontend
      const reportId = InsightService.saveManualReport(projectId, orgId, reportData);
      
      // Trigger notification
      try {
        await NotificationService.sendDailySummary(projectId, orgId, reportData.summary);
      } catch (e) {
        console.error("Failed to send notification for saved report", e);
      }

      return res.status(200).json({ id: reportId, ...reportData });
    } catch (e: any) {
      console.error('API Error in saveReport:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async saveActions(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, actions } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !actions) return res.status(400).json({ error: 'projectId and actions are required' });

      ActionService.saveManualActions(projectId, orgId, actions);
      
      return res.status(200).json({ success: true, count: actions.length });
    } catch (e: any) {
      console.error('API Error in saveActions:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async generateActions(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const actions = await ActionService.generateActions(projectId, orgId);
      
      return res.status(200).json(actions);
    } catch (e: any) {
      console.error('API Error in generateActions:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async processCommit(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, commitSha, message, author } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !commitSha || !message) return res.status(400).json({ error: 'Missing required fields' });

      const { TaskMatchingEngine } = await import('../services/ai/matching.service.js');
      const { TaskUpdateService } = await import('../services/taskUpdate.service.js');
      const { GithubService } = await import('../integrations/github.service.js');
      const { db } = await import('../db.js');

      // 1. AI Matching
      const match = await TaskMatchingEngine.processCommit(projectId, orgId, {
        sha: commitSha,
        message,
        author: author || 'unknown'
      });

      if (!match) return res.status(400).json({ error: 'Matching failed' });

      // 2. Atomic Update
      const result = await TaskUpdateService.applyCommitMatch(orgId, projectId, commitSha, match);

      // 3. Mark commit processed
      const commitRecord = db.prepare('SELECT id FROM commit_log WHERE commitSha = ? AND projectId = ? AND orgId = ?').get(commitSha, projectId, orgId) as any;
      if (commitRecord) {
        GithubService.markCommitProcessed(commitRecord.id, orgId);
      }

      return res.json({ success: true, match, updateResult: result });
    } catch (e: any) {
      console.error('AI Error in processCommit:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  // ==========================================
  // AOC (AGENT ORCHESTRATION CORE) CONTROLLER ENDPOINTS
  // ==========================================

  static async getActiveDag(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = req.query.projectId as string;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { AgentOrchestrationCore } = await import('../services/ai/aoc.service.js');
      const activeDag = AgentOrchestrationCore.getActiveDagRun(projectId);
      const pendingGates = AgentOrchestrationCore.listPendingGates(projectId);

      return res.status(200).json({ activeDag, pendingGates });
    } catch (e: any) {
      console.error('Error fetching active DAG:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async generateDag(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, title, prompt } = req.body;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId || !title || !prompt) return res.status(400).json({ error: 'projectId, title, and prompt are required' });

      const { AgentOrchestrationCore } = await import('../services/ai/aoc.service.js');
      const dagRunId = await AgentOrchestrationCore.convertToDag(projectId, orgId, title, prompt);

      return res.status(200).json({ success: true, dagRunId });
    } catch (e: any) {
      console.error('Error generating DAG:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async decideGate(req: AuthenticatedRequest, res: Response) {
    try {
      const { gateId, status, note } = req.body;
      const orgId = req.tenant?.orgId;
      const userEmail = req.user?.email || 'admin@aiscale.com';

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!gateId || !status) return res.status(400).json({ error: 'gateId and status are required' });

      const { AgentOrchestrationCore } = await import('../services/ai/aoc.service.js');
      const result = await AgentOrchestrationCore.decideGate(gateId, status, note || '', userEmail);

      return res.status(200).json(result);
    } catch (e: any) {
      console.error('Error deciding gate:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async getAgents(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = req.query.projectId as string;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { AgentOrchestrationCore } = await import('../services/ai/aoc.service.js');
      const agents = AgentOrchestrationCore.listProjectAgents(projectId);

      return res.status(200).json({ agents });
    } catch (e: any) {
      console.error('Error fetching agents:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async getMessages(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = req.query.projectId as string;
      const orgId = req.tenant?.orgId;

      if (!orgId) return res.status(403).json({ error: 'Organization context missing' });
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const { AgentOrchestrationCore } = await import('../services/ai/aoc.service.js');
      const messages = AgentOrchestrationCore.getMessageHistory(projectId);

      return res.status(200).json({ messages });
    } catch (e: any) {
      console.error('Error fetching messages:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async generateStructured(req: AuthenticatedRequest, res: Response) {
    try {
      const { prompt, schema } = req.body;
      if (!prompt || !schema) {
        return res.status(400).json({ error: 'prompt and schema are required' });
      }

      const { LlmService } = await import('../services/ai/llm.service.js');
      const result = await LlmService.generateStructured<any>(prompt, schema);
      return res.status(200).json(result);
    } catch (e: any) {
      console.error('Error generating structured LLM response:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }
}


