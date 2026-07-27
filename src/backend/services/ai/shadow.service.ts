import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { InsightService } from './insight.service.js';
import { ActionService } from './action.service.js';
import { ProjectService } from '../project.service.js';
import { TaskService } from '../task.service.js';
import { LlmService } from './llm.service.js';
import { Type } from '@google/genai';

export class ShadowService {
  /**
   * Run the shadow pipeline for a project based on a new commit.
   */
  static async runShadowPipeline(projectId: string, orgId: string, commitSha: string, commitMessage: string) {
    console.log(`[SHADOW MODE] Running pipeline for Project: ${projectId}, Commit: ${commitSha}`);
    
    // 1. Shadow Prediction (Commit -> Task)
    const { TaskMatchingEngine } = await import('./matching.service.js');
    const match = await TaskMatchingEngine.processCommit(projectId, orgId, {
       sha: commitSha,
       message: commitMessage,
       author: 'shadow-mode'
    });
    
    if (match) {
      db.prepare(`
        INSERT INTO shadow_task_predictions (id, projectId, orgId, commitSha, predictedTaskId, confidence)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(uuidv4(), projectId, orgId, commitSha, match.matchedTaskId, match.confidence);
    }

    // 2. Shadow Insight Generation
    await this.generateShadowReport(projectId, orgId);

    // 3. Shadow Action Generation
    await this.generateShadowActions(projectId, orgId);
    
    console.log(`[SHADOW MODE] Pipeline complete for Commit: ${commitSha}`);
  }

  /**
   * Generates a project report but stores it in shadow tables.
   */
  static async generateShadowReport(projectId: string, orgId: string) {
    // We basically mirror InsightService but write to shadow_reports
    const tasks = TaskService.getTasksByProject(projectId, orgId) as any[];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'done').length;
    const progressPercentage = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    // We reuse the public insight generation logic for the content
    // Actually, InsightService.generateProjectInsights is bound to its table.
    // Let's call it and then move/mirror its result or recreate logic here for true isolation.
    
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) return;

    // Detection logic simplified for shadow (mirroring InsightService)
    const delayedTasksCount = tasks.filter(t => t.status !== 'done').length; // Simple proxy for shadow
    let riskLevel = 'LOW';
    if (delayedTasksCount > 5) riskLevel = 'MEDIUM';
    if (delayedTasksCount > 10) riskLevel = 'HIGH';

    const prompt = `
      [SHADOW MODE ANALYSIS]
      Generate a shadow report for project: ${project.name}.
      This is for internal testing only.
      Tasks: ${totalTasks}, Progress: ${progressPercentage.toFixed(1)}%.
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

    db.prepare(`
      INSERT INTO shadow_reports (id, projectId, orgId, progressPercentage, riskLevel, summary, risks, recommendations, nextActions)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(),
      projectId,
      orgId,
      progressPercentage,
      riskLevel,
      aiResult.summary,
      JSON.stringify(aiResult.risks || []),
      JSON.stringify(aiResult.recommendations || []),
      JSON.stringify(aiResult.nextActions || [])
    );
  }

  /**
   * Generates actions but stores them in shadow tables.
   */
  static async generateShadowActions(projectId: string, orgId: string) {
    const reportStmt = db.prepare('SELECT * FROM shadow_reports WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC LIMIT 1');
    const shadowReport = reportStmt.get(projectId, orgId) as any;
    if (!shadowReport) return;

    const tasks = TaskService.getTasksByProject(projectId, orgId) as any[];
    const nonDoneTasks = tasks.filter(t => t.status !== 'done');

    const prompt = `
      [SHADOW MODE DECISION]
      Generate actions based on shadow report: ${shadowReport.summary}
      Active tasks: ${JSON.stringify(nonDoneTasks.map(t => t.title))}
    `;

    const schema = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING },
          taskId: { type: Type.STRING },
          title: { type: Type.STRING },
          reason: { type: Type.STRING },
          recommendation: { type: Type.STRING },
          confidence: { type: Type.NUMBER }
        },
        required: ["type", "taskId", "title", "reason", "recommendation", "confidence"]
      }
    };

    const aiActions = await LlmService.generateStructured<any[]>(prompt, schema);

    const insertStmt = db.prepare(`
      INSERT INTO shadow_actions (id, projectId, orgId, actionType, targetTaskId, title, reason, recommendation, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const a of aiActions) {
      if (a.confidence >= 0.6) {
        insertStmt.run(uuidv4(), projectId, orgId, a.type, a.taskId, a.title, a.reason, a.recommendation, JSON.stringify({ confidence: a.confidence }));
      }
    }
  }

  /**
   * Generates a comparison between shadow predictions and reality.
   */
  static async generateComparisonReport(projectId: string, orgId: string) {
    const predictions = db.prepare('SELECT * FROM shadow_task_predictions WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];
    const activities = db.prepare('SELECT * FROM task_activity WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];

    // Match prediction to actual activity by commitSha
    let correctCount = 0;
    let totalCount = predictions.length;

    for (const pred of predictions) {
      const actual = activities.find(a => a.commitSha === pred.commitSha);
      if (actual && actual.taskId === pred.predictedTaskId) {
        correctCount++;
      }
    }

    const accuracy = totalCount > 0 ? (correctCount / totalCount) : 1;

    const metrics = {
      totalPredictions: totalCount,
      correctPredictions: correctCount,
      actualActivitiesProcessed: activities.length,
      shadowReportsGenerated: (db.prepare('SELECT count(*) as count FROM shadow_reports WHERE projectId = ? AND orgId = ?').get(projectId, orgId) as any).count,
      shadowActionsGenerated: (db.prepare('SELECT count(*) as count FROM shadow_actions WHERE projectId = ? AND orgId = ?').get(projectId, orgId) as any).count
    };

    db.prepare(`
      INSERT INTO shadow_vs_reality_report (id, projectId, orgId, accuracy, metrics)
      VALUES (?, ?, ?, ?, ?)
    `).run(uuidv4(), projectId, orgId, accuracy, JSON.stringify(metrics));

    return { accuracy, metrics };
  }
}
