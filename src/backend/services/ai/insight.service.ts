import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { ProjectService } from '../project.service.js';
import { TaskService } from '../task.service.js';
import { AnalysisService } from './analysis.service.js';
import { LlmService } from './llm.service.js';
import { NotificationService } from '../notification.service.js';
import { Type } from '@google/genai';

export class InsightService {
  static async generateProjectInsights(projectId: string, orgId: string) {
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");

    const analysis = AnalysisService.getAnalysis(projectId, orgId);
    
    // Fetch all tasks
    const tasks = TaskService.getTasksByProject(projectId, orgId) as any[];
    
    // Fetch task activity
    const activityStmt = db.prepare('SELECT taskId, createdAt FROM task_activity WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC');
    const activities = activityStmt.all(projectId, orgId) as any[];

    // Compute basic metrics
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'done').length;
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
    const pendingTasks = tasks.filter(t => t.status === 'pending').length;

    const progressPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
    
    const avgEstimatedHours = totalTasks > 0 
      ? tasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0) / totalTasks 
      : 0;
    const totalEstimatedHours = tasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0);

    // Build lookup for last activity per task
    const lastActivityByTask: Record<string, any> = {};
    for (const act of activities) {
      if (!lastActivityByTask[act.taskId]) {
        lastActivityByTask[act.taskId] = new Date(act.createdAt).getTime();
      }
    }

    const now = Date.now();
    const FORTY_EIGHT_HOURS = 48 * 60 * 60 * 1000;

    const delayedTasks: any[] = [];
    const stalledTasks: any[] = [];

    // Helper: are dependencies completed?
    const areDependenciesCompleted = (taskDeps: string[], allTasks: any[]) => {
      if (!taskDeps || taskDeps.length === 0) return true;
      for (const depTitle of taskDeps) {
        const depTask = allTasks.find(t => t.title === depTitle);
        if (depTask && depTask.status !== 'done') {
          return false;
        }
      }
      return true;
    };

    tasks.forEach(t => {
      // Delay Detection
      if (t.status !== 'done') {
        const lastActTime = lastActivityByTask[t.id];
        // If there is activity, check if older than 48h. If NO activity, check task creation time?
        const timeSinceLastAct = lastActTime ? (now - lastActTime) : (now - new Date(t.createdAt).getTime());
        if (timeSinceLastAct > FORTY_EIGHT_HOURS) {
          delayedTasks.push(t);
        }
      }

      // Stall Detection
      if (t.status === 'pending') {
        if (areDependenciesCompleted(t.dependencies, tasks)) {
          stalledTasks.push(t);
        }
      }
    });

    // Risk Scoring Implementation
    const pctDelayed = totalTasks > 0 ? (delayedTasks.length / totalTasks) * 100 : 0;
    const pctStalled = totalTasks > 0 ? (stalledTasks.length / totalTasks) * 100 : 0;
    
    // Simplistic risk score (0-100)
    let riskScore = 0;
    riskScore += pctDelayed * 0.5; // Up to 50 pts
    riskScore += pctStalled * 0.5; // Up to 50 pts
    
    let riskLevel = 'LOW';
    if (riskScore > 30) riskLevel = 'MEDIUM';
    if (riskScore > 60) riskLevel = 'HIGH';

    // 6. AI Reasoning Layer
    const prompt = `
      You are an elite Project Management AI.
      Analyze the current state of the project and generate a structured executive report.

      Data Summary:
      - Project Name: ${project.name}
      - Total Tasks: ${totalTasks}
      - Progress: ${progressPercentage.toFixed(1)}% (${completedTasks} done, ${inProgressTasks} in progress, ${pendingTasks} pending)
      - Estimated Total Hours: ${totalEstimatedHours}
      - Risk Level Calculated: ${riskLevel}

      Delayed Tasks (${delayedTasks.length}):
      ${JSON.stringify(delayedTasks.map(t => ({ title: t.title, status: t.status })))}

      Stalled Tasks (${stalledTasks.length}) (Ready to start but pending):
      ${JSON.stringify(stalledTasks.map(t => ({ title: t.title, status: t.status })))}

      Based on this data, provide:
      1. A concise, professional summary of the project state.
      2. Key risks identified (focus on delays and blocked work).
      3. Actionable recommendations to mitigate the risks.
      4. Clear next actions for the team.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        summary: { type: Type.STRING },
        risks: { type: Type.ARRAY, items: { type: Type.STRING } },
        recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        nextActions: { type: Type.ARRAY, items: { type: Type.STRING } }
      },
      required: ["summary", "risks", "recommendations", "nextActions"]
    };

    const aiResult = await LlmService.generateStructured<any>(prompt, schema);

    // 7. Save to DB
    const reportId = uuidv4();
    const insertStmt = db.prepare(`
      INSERT INTO project_reports (id, projectId, orgId, progressPercentage, riskLevel, summary, risks, recommendations, nextActions)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertStmt.run(
      reportId,
      projectId,
      orgId,
      progressPercentage,
      riskLevel,
      aiResult.summary,
      JSON.stringify(aiResult.risks || []),
      JSON.stringify(aiResult.recommendations || []),
      JSON.stringify(aiResult.nextActions || [])
    );

    try {
      await NotificationService.sendDailySummary(projectId, orgId, aiResult.summary);
    } catch (e) {
      console.error("Failed to send insights automated notification", e);
    }

    return this.getLatestReport(projectId, orgId);
  }

  static saveManualReport(projectId: string, orgId: string, data: any) {
    const reportId = uuidv4();
    const insertStmt = db.prepare(`
      INSERT INTO project_reports (id, projectId, orgId, progressPercentage, riskLevel, summary, risks, recommendations, nextActions)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertStmt.run(
      reportId,
      projectId,
      orgId,
      data.progressPercentage || 0,
      data.riskLevel || 'LOW',
      data.summary,
      JSON.stringify(data.risks || []),
      JSON.stringify(data.recommendations || []),
      JSON.stringify(data.nextActions || [])
    );

    return reportId;
  }

  static getLatestReport(projectId: string, orgId: string) {
    const stmt = db.prepare('SELECT * FROM project_reports WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC LIMIT 1');
    const report = stmt.get(projectId, orgId) as any;
    
    if (report) {
      const safeParse = (val: any) => {
        if (typeof val !== 'string' || !val.trim()) return [];
        try {
          return JSON.parse(val);
        } catch (e) {
          return [];
        }
      };
      
      report.risks = safeParse(report.risks);
      report.recommendations = safeParse(report.recommendations);
      report.nextActions = safeParse(report.nextActions);
    }
    
    return report;
  }
}
