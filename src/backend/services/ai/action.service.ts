import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { InsightService } from './insight.service.js';
import { TaskService } from '../task.service.js';
import { LlmService } from './llm.service.js';
import { InterventionService } from './intervention.service.js';
import { ActionEngine } from '../../actions/action.engine.js';
import { Type } from '@google/genai';

export class ActionService {
  static async generateActions(projectId: string, orgId: string) {
    const report = InsightService.getLatestReport(projectId, orgId);
    if (!report) {
       throw new Error("No project report found. Generate insights first.");
    }

    const tasks = TaskService.getTasksByProject(projectId, orgId) as any[];
    const nonDoneTasks = tasks.filter((t: any) => t.status !== 'done');

    // Get adapted behavioral framing
    const intervention = InterventionService.getAdaptedStyle(projectId, orgId);

    const prompt = `
      You are an elite AI Project Manager.
      Review the executive report and the active tasks. Your goal is to generate structured operational actions.
      
      ADAPTIVE COMMUNICATION STYLE: ${intervention.style}
      - DIRECT: Focus on urgent actions. Punchy, action-oriented tone.
      - ANALYTICAL: Provide deep reasoning and logic. Explain patterns.
      - STRATEGIC: Highlight long-term impact on mission and timeline.
      - MINIMAL: Extremely concise instructions. Only vital info.

      Project State:
      - Risk Level: ${report.riskLevel}
      - Summary: ${report.summary}
      
      Active Tasks:
      ${JSON.stringify(nonDoneTasks.map((t: any) => ({id: t.id, title: t.title, status: t.status})))}
      
      Generate a list of actionable operational decisions.
      Return a JSON array where each object has:
      - type: strictly one of ["REASSIGN_TASK", "SPLIT_TASK", "REPRIORITIZE", "INVESTIGATE_BLOCKER"]
      - taskId: ID of the relevant active task
      - title: A short description of the action
      - situation: What is currently happening
      - reason: Why this recommendation matters
      - expectedImpact: Outcome of executing this
      - recommendation: A simple instruction on how to execute this
      - confidence: Float (0.0 - 1.0)
      - externalSystem: optional "github", "jira", or "telegram"
      - externalActionType: required if externalSystem is set (e.g. "CREATE_ISSUE", "SEND_ALERT", "CREATE_TICKET")
      - externalPayload: required if externalSystem is set (JSON object)

      IMPORTANT: Use simple, non-technical language. Do not mention system trust scores.
    `;

    const schema = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { 
            type: Type.STRING, 
            enum: ["REASSIGN_TASK", "SPLIT_TASK", "REPRIORITIZE", "INVESTIGATE_BLOCKER"] 
          },
          taskId: { type: Type.STRING },
          title: { type: Type.STRING },
          situation: { type: Type.STRING },
          reason: { type: Type.STRING },
          expectedImpact: { type: Type.STRING },
          recommendation: { type: Type.STRING },
          confidence: { type: Type.NUMBER },
          externalSystem: { type: Type.STRING },
          externalActionType: { type: Type.STRING },
          externalPayload: { type: Type.OBJECT }
        },
        required: ["type", "taskId", "title", "situation", "reason", "expectedImpact", "recommendation", "confidence"]
      }
    };

    const aiActions = await LlmService.generateStructured<any[]>(prompt, schema);

    const validActions = aiActions.filter(a => a.confidence >= 0.6);

    const insertStmt = db.prepare(`
      INSERT INTO action_log (
        id, projectId, orgId, actionType, targetTaskId, title, 
        situation, reason, expectedImpact, recommendation, metadata,
        presentationStyle, urgency
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const savedActions: any[] = [];
    const saveMany = db.transaction((actionsToSave) => {
      for (const a of actionsToSave) {
        // Validate taskId exists and belongs to the project
        const taskExists = tasks.find((t: any) => t.id === a.taskId);
        if (taskExists) {
          const id = uuidv4();
          insertStmt.run(
            id, 
            projectId, 
            orgId, 
            a.type, 
            a.taskId, 
            a.title,
            a.situation,
            a.reason,
            a.expectedImpact,
            a.recommendation, 
            JSON.stringify({ 
              confidence: a.confidence,
              externalSystem: a.externalSystem,
              externalActionType: a.externalActionType,
              externalPayload: a.externalPayload
            }),
            intervention.style,
            intervention.urgency
          );
          savedActions.push({ 
            ...a, 
            id, 
            status: 'suggested',
            presentationStyle: intervention.style,
            urgency: intervention.urgency
          });
        }
      }
    });

    saveMany(validActions);

    return savedActions;
  }

  static getActionsByProject(projectId: string, orgId: string) {
    const stmt = db.prepare('SELECT * FROM action_log WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC');
    const actions = stmt.all(projectId, orgId) as any[];
    return actions.map(a => ({
      ...a,
      metadata: a.metadata ? JSON.parse(a.metadata) : {}
    }));
  }

  static updateActionStatus(actionId: string, status: 'accepted' | 'rejected' | 'executed', orgId: string) {
    const stmt = db.prepare('UPDATE action_log SET status = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ? AND orgId = ?');
    const result = stmt.run(status, actionId, orgId);
    if (result.changes === 0) {
       throw new Error("Action not found or you don't have access.");
    }
  }

  static getAction(actionId: string, orgId: string) {
     const stmt = db.prepare('SELECT * FROM action_log WHERE id = ? AND orgId = ?');
     return stmt.get(actionId, orgId) as any;
  }

  static async executeAction(actionId: string, orgId: string) {
    const action = this.getAction(actionId, orgId);
    if (!action) throw new Error("Action not found");

    if (action.status === 'executed') {
       return { success: false, message: 'Already executed' };
    }

    if (action.actionType === 'REPRIORITIZE') {
        const updateTask = db.prepare('UPDATE tasks SET taskOrder = 0 WHERE id = ? AND orgId = ?');
        updateTask.run(action.targetTaskId, orgId);
        this.updateActionStatus(actionId, 'executed', orgId);
        
        // Success message
        let message = 'Task reprioritized to top.';

        // Check for external integration
        const metadata = JSON.parse(action.metadata || '{}');
        if (metadata.externalSystem) {
          const externalResult = await ActionEngine.executeAction({
            actionId: action.id,
            projectId: action.projectId,
            orgId: action.orgId,
            actionType: metadata.externalActionType,
            targetSystem: metadata.externalSystem,
            payload: metadata.externalPayload,
            confidence: metadata.confidence
          });
          message += ` External integration (${metadata.externalSystem}) result: ${externalResult.actionSummary}`;
        }

        return { success: true, message };
    }
    
    // Check for purely external actions or other types
    const metadata = JSON.parse(action.metadata || '{}');
    if (metadata.externalSystem) {
      const externalResult = await ActionEngine.executeAction({
        actionId: action.id,
        projectId: action.projectId,
        orgId: action.orgId,
        actionType: metadata.externalActionType,
        targetSystem: metadata.externalSystem,
        payload: metadata.externalPayload,
        confidence: metadata.confidence
      });
      if (externalResult.status === 'success') {
        this.updateActionStatus(actionId, 'executed', orgId);
      }
      return { 
        success: externalResult.status === 'success', 
        message: externalResult.actionSummary 
      };
    }

    return { success: false, message: `No safe automated execution or external integration mapped for ${action.actionType}` };
  }

  static saveManualActions(projectId: string, orgId: string, actions: any[]) {
    // Get adapted behavioral framing
    const intervention = InterventionService.getAdaptedStyle(projectId, orgId);

    const insertStmt = db.prepare(`
      INSERT INTO action_log (
        id, projectId, orgId, actionType, targetTaskId, title, 
        situation, reason, expectedImpact, recommendation, metadata,
        presentationStyle, urgency
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const saveMany = db.transaction((actionsToSave) => {
      for (const a of actionsToSave) {
        const id = uuidv4();
        insertStmt.run(
          id, 
          projectId, 
          orgId, 
          a.actionType, 
          a.taskId || null, 
          a.title,
          a.situation,
          a.reason,
          a.expectedImpact,
          a.recommendation, 
          JSON.stringify({ 
            confidence: a.confidence,
            externalSystem: a.externalSystem,
            externalActionType: a.externalActionType,
            externalPayload: a.externalPayload
          }),
          intervention.style,
          a.urgency || intervention.urgency
        );
      }
    });

    saveMany(actions);
  }
}
