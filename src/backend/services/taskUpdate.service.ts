import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import { eventBus, SystemEvents } from './eventBus.service.js';
import { MatchResult } from './ai/matching.service.js';
import { AuditService, LogEventType, LogStatus } from './audit.service.js';
import { UsageService, MetricType } from './usage.service.js';

export class TaskUpdateService {
  /**
   * Performs an atomic update of a task based on a match result.
   * This is transactional to ensure consistency.
   */
  static async applyCommitMatch(orgId: string, projectId: string, commitSha: string, match: MatchResult) {
    if (match.confidence < 0.6) {
      console.log(`[TaskUpdateService] Skipping update for commit ${commitSha}: Confidence too low (${match.confidence})`);
      
      AuditService.logEvent({
        projectId,
        orgId,
        eventType: LogEventType.TASK_UPDATE,
        status: LogStatus.FAILURE,
        commitSha,
        error: "Low confidence rejection"
      });

      return { updated: false, reason: "Low confidence" };
    }

    const { matchedTaskId, suggestedStatus, isNewTaskNeeded, newTaskTemplate, suggestedScopeUpdate } = match;

    const transaction = db.transaction(() => {
      // 0. Double check deduplication within transaction
      const isProcessed = db.prepare('SELECT processed FROM commit_log WHERE commitSha = ? AND projectId = ?')
        .get(commitSha, projectId) as any;
      
      if (isProcessed?.processed) {
        return { updated: false, reason: "Already processed" };
      }

      let finalTaskId = matchedTaskId;

      // New Task Generation
      if (isNewTaskNeeded && newTaskTemplate) {
        finalTaskId = uuidv4();
        db.prepare(`
          INSERT INTO tasks (id, projectId, orgId, title, description, priority, status)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
          finalTaskId, 
          projectId, 
          orgId, 
          newTaskTemplate.title, 
          newTaskTemplate.description, 
          newTaskTemplate.priority, 
          suggestedStatus
        );
        
        db.prepare(`
          INSERT INTO task_history (id, taskId, changeType, newContent, reasoning)
          VALUES (?, ?, 'initial_creation', ?, ?)
        `).run(uuidv4(), finalTaskId, newTaskTemplate.description, match.reasoning);
      }

      // 1. Verify task exists or was just created
      const task = db.prepare('SELECT status, description FROM tasks WHERE id = ? AND projectId = ? AND orgId = ?')
        .get(finalTaskId, projectId, orgId) as any;

      if (!task) return { updated: false, reason: "Task not found" };

      // Scope Evolution
      if (suggestedScopeUpdate && finalTaskId) {
        const newDescription = task.description + "\n\n---\n**AI SCOPE UPDATE:** " + suggestedScopeUpdate;
        db.prepare('UPDATE tasks SET description = ?, scopeStatus = "expanded" WHERE id = ?')
          .run(newDescription, finalTaskId);
        
        db.prepare(`
          INSERT INTO task_history (id, taskId, changeType, previousContent, newContent, reasoning)
          VALUES (?, ?, 'scope_expansion', ?, ?, ?)
        `).run(uuidv4(), finalTaskId, task.description, newDescription, match.reasoning);
      }

      // 2. Business logic: Don't revert done tasks
      if (task.status === 'done' && suggestedStatus === 'in_progress') {
        // Even if we don't update status, we still mark it as processed
        db.prepare('UPDATE commit_log SET processed = 1 WHERE commitSha = ? AND projectId = ?')
          .run(commitSha, projectId);
        return { updated: true, taskId: finalTaskId, statusChanged: false, reason: "Task already done (scope updated)" };
      }

      const statusChanged = task.status !== suggestedStatus;

      // 3. Update task status if needed
      if (statusChanged) {
        db.prepare('UPDATE tasks SET status = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?')
          .run(suggestedStatus, finalTaskId);
      }

      // 4. Update commit log as processed
      db.prepare('UPDATE commit_log SET processed = 1 WHERE commitSha = ? AND projectId = ?')
        .run(commitSha, projectId);

      // 5. Log activity
      db.prepare(`
        INSERT INTO task_activity (id, taskId, projectId, orgId, source, reference, action, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(),
        finalTaskId,
        projectId,
        orgId,
        'github',
        commitSha,
        statusChanged ? 'updated' : (isNewTaskNeeded ? 'created' : 'matched'),
        JSON.stringify({ 
          confidence: match.confidence, 
          previousStatus: task.status, 
          newStatus: suggestedStatus,
          reasoning: match.reasoning,
          isNewTask: !!isNewTaskNeeded,
          scopeExpanded: !!suggestedScopeUpdate
        })
      );

      return { updated: true, taskId: finalTaskId, statusChanged, newStatus: suggestedStatus };
    });

    try {
      const result = transaction();

      if (result.updated) {
        AuditService.logEvent({
          projectId,
          orgId,
          eventType: LogEventType.TASK_UPDATE,
          status: LogStatus.SUCCESS,
          commitSha,
          payload: result
        });

        UsageService.trackMetric(orgId, MetricType.TASKS_UPDATED);

        // Emit Internal Events
        eventBus.emitTyped(SystemEvents.TASK_UPDATED, { 
          projectId, 
          orgId, 
          taskId: result.taskId, 
          status: result.newStatus 
        });

        if (result.statusChanged) {
          eventBus.emitTyped(SystemEvents.PROGRESS_UPDATED, { projectId, orgId });
        }
      } else {
        AuditService.logEvent({
          projectId,
          orgId,
          eventType: LogEventType.TASK_UPDATE,
          status: LogStatus.FAILURE,
          commitSha,
          error: result.reason
        });
      }

      return result;
    } catch (err: any) {
      console.error("[TaskUpdateService] Transaction failed:", err);
      
      AuditService.logEvent({
        projectId,
        orgId,
        eventType: LogEventType.TASK_UPDATE,
        status: LogStatus.FAILURE,
        commitSha,
        error: err.message
      });

      return { updated: false, reason: "Transaction error" };
    }
  }
}
