import { LlmService } from './llm.service.js';
import { TaskService } from '../task.service.js';
import { Type, Schema } from '@google/genai';
import { eventBus, SystemEvents } from '../eventBus.service.js';
import { UsageService, MetricType } from '../usage.service.js';

export interface MatchResult {
  matchedTaskId: string | null;
  confidence: number;
  suggestedStatus: 'in_progress' | 'done';
  reasoning: string;
  isNewTaskNeeded?: boolean;
  newTaskTemplate?: {
    title: string;
    description: string;
    priority: 'low' | 'medium' | 'high';
  };
  suggestedScopeUpdate?: string;
}

export class TaskMatchingEngine {
  static async processCommit(projectId: string, orgId: string, commitPayload: { sha: string; message: string; author: string }) {
    console.log(`[TaskMatchingEngine] Processing commit: ${commitPayload.message} for project ${projectId}`);
    
    // 1. Emit COMMIT_RECEIVED
    eventBus.emitTyped(SystemEvents.COMMIT_RECEIVED, { projectId, orgId, ...commitPayload });

    // 2. Load context (tasks)
    const tasks = TaskService.getTasksByProject(projectId, orgId);
    
    // 3. AI Matching
    await UsageService.checkLimit(orgId, MetricType.AI_CALLS);
    
    const prompt = `
      You are an elite technical project manager and software architect.
      Analyze the provided commit and match it to an existing task, or suggest a new task if it represents meaningful engineering work that is currently untracked.
      
      Commit Message: "${commitPayload.message}"
      Author: ${commitPayload.author}

      Existing Tasks:
      ${tasks.length > 0 ? JSON.stringify(tasks.map((t: any) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        status: t.status
      })), null, 2) : "NO TASKS FOUND. This is an initial onboarding."}
      
      Workflow Rules:
      1. If the commit matches an existing task with >70% confidence, provide matchedTaskId.
      2. If you match a task, but the commit adds new technical scope not mentioned in the original description, provide suggestedScopeUpdate.
      3. If no task matches well AND the commit is not a trivial fix (e.g. it adds a feature, a significant refactor, or a bug fix for a logic error):
         - Set matchedTaskId to null.
         - Set isNewTaskNeeded to true.
         - Provide a newTaskTemplate (title, description, priority).
      4. "suggestedStatus" should be "done" if the commit seems to complete the work, else "in_progress".
    `;

    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        matchedTaskId: { type: Type.STRING, description: "The ID of the matched task", nullable: true },
        confidence: { type: Type.NUMBER, description: "A float score between 0 and 1" },
        suggestedStatus: { type: Type.STRING, enum: ["in_progress", "done"] },
        reasoning: { type: Type.STRING, description: "Detailed reasoning" },
        isNewTaskNeeded: { type: Type.BOOLEAN },
        newTaskTemplate: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            priority: { type: Type.STRING }
          },
          required: ["title", "description", "priority"],
          nullable: true
        },
        suggestedScopeUpdate: { type: Type.STRING, description: "Evolution of task scope suggested by this change", nullable: true }
      },
      required: ["matchedTaskId", "confidence", "suggestedStatus", "reasoning"]
    };

    try {
      const match = await LlmService.generateStructured<MatchResult>(prompt, schema);
      
      // Audit Decision
      const { AuditService } = await import('../audit.service.js');
      AuditService.logAiDecision({
        projectId,
        orgId,
        commitSha: commitPayload.sha,
        inputData: { commit: commitPayload, tasks: tasks.length },
        matchResult: match,
        reasoning: match.reasoning,
        confidence: match.confidence
      });

      UsageService.trackMetric(orgId, MetricType.AI_CALLS);

      // 4. Emit TASK_MATCHED
      eventBus.emitTyped(SystemEvents.TASK_MATCHED, { 
        projectId, 
        orgId, 
        commitSha: commitPayload.sha, 
        match 
      });

      return match;
    } catch (e: any) {
      console.error("[TaskMatchingEngine] AI Matching failed:", e);
      
      const { AuditService, LogEventType, LogStatus } = await import('../audit.service.js');
      AuditService.logEvent({
        projectId,
        orgId,
        eventType: LogEventType.AI_MATCHING,
        status: LogStatus.FAILURE,
        commitSha: commitPayload.sha,
        error: e.message
      });

      throw e;
    }
  }
}
