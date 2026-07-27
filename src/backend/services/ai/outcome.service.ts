import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { TaskService } from '../task.service.js';
import { LlmService } from './llm.service.js';
import { Type } from '@google/genai';
import { ControlService } from '../autonomy/control.service.js';

export class OutcomeService {
  /**
   * Evaluates the real-world impact of an executed action.
   */
  static async evaluateActionOutcome(actionId: string, orgId: string) {
    const action = db.prepare('SELECT * FROM action_log WHERE id = ? AND orgId = ?').get(actionId, orgId) as any;
    if (!action || action.status !== 'executed') {
      throw new Error('Only executed actions can be evaluated');
    }

    const projectId = action.projectId;
    const actionType = action.actionType;
    const metadata = JSON.parse(action.metadata || '{}');
    const targetTaskId = action.targetTaskId;

    // 1. Gather real signals
    const tasks = TaskService.getTasksByProject(projectId, orgId) as any[];
    const targetTask = tasks.find(t => t.id === targetTaskId);
    const recentActivity = db.prepare('SELECT * FROM task_activity WHERE projectId = ? AND orgId = ? AND createdAt > ?').all(projectId, orgId, action.createdAt) as any[];
    
    // 2. AI-powered impact assessment
    const prompt = `
      You are an AI Project Outcome Validator.
      Evaluate the success of an AI-driven project management action.
      
      Action: ${action.title}
      Type: ${actionType}
      Reasoning: ${action.reason}
      Recommendation: ${action.recommendation}
      
      Real-world context since execution:
      - Target Task Status: ${targetTask?.status || 'Unknown'}
      - Recent Commits: ${recentActivity.length}
      - Project State: ${tasks.length} total tasks.
      
      Compare the expected outcome vs. what actually happened.
      - Expected: Progress update or resolution of identified issue.
      - Actual: Determine based on context.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        actualOutcome: { type: Type.STRING },
        successScore: { type: Type.NUMBER, description: "0-100 score of how well the action worked" },
        impactType: { type: Type.STRING, enum: ["POSITIVE", "NEGATIVE", "NEUTRAL"] },
        reasoning: { type: Type.STRING }
      },
      required: ["actualOutcome", "successScore", "impactType", "reasoning"]
    };

    const evaluation = await LlmService.generateStructured<any>(prompt, schema);

    // 3. Persist outcome
    db.prepare(`
      INSERT INTO action_outcomes (id, actionId, projectId, orgId, actionType, expectedOutcome, actualOutcome, successScore, impactType)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(),
      actionId,
      projectId,
      orgId,
      actionType,
      action.recommendation,
      evaluation.actualOutcome,
      evaluation.successScore,
      evaluation.impactType
    );

    // 4. Update trust and autonomy recalibration (async)
    ControlService.calculateTrust(projectId, orgId).catch(console.error);

    return evaluation;
  }

  static getProjectOutcomes(projectId: string, orgId: string) {
    return db.prepare('SELECT * FROM action_outcomes WHERE projectId = ? AND orgId = ? ORDER BY measuredAt DESC').all(projectId, orgId);
  }

  static async generateReliabilityReport(projectId: string, orgId: string) {
    const outcomes = this.getProjectOutcomes(projectId, orgId) as any[];
    
    const stats = {
      totalActions: outcomes.length,
      successRate: outcomes.filter(o => o.impactType === 'POSITIVE').length / (outcomes.length || 1),
      avgScore: outcomes.reduce((acc, o) => acc + (o.successScore || 0), 0) / (outcomes.length || 1),
      byType: {} as Record<string, { count: number, score: number }>
    };

    for (const o of outcomes) {
      if (!stats.byType[o.actionType]) stats.byType[o.actionType] = { count: 0, score: 0 };
      stats.byType[o.actionType].count++;
      stats.byType[o.actionType].score += o.successScore;
    }

    const typeReliability = Object.entries(stats.byType).map(([type, data]) => ({
      type,
      reliability: data.score / data.count,
      isReliable: (data.score / data.count) >= 75
    }));

    return {
      stats,
      typeReliability,
      recommendation: stats.avgScore < 60 ? "Revert to Human-Only Execution" : "Maintain Autonomy"
    };
  }
}
