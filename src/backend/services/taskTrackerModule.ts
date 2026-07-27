import { db } from '../db.js';
import { QueueService } from './queue.service.js';
import crypto from 'crypto';

export class TaskTrackerModule {
  private static extractTaskIds(text: string): string[] {
    const rx = /TASK-[A-Za-z0-9]+/g;
    const matches = text.match(rx);
    return matches ? Array.from(new Set(matches)) : [];
  }

  static async handleWebhookEvent(projectId: string, orgId: string, event: string, payload: any) {
    if (event === 'push') {
      const commits = payload.commits || [];
      for (const commit of commits) {
        const taskIds = this.extractTaskIds(commit.message);
        
        if (taskIds.length === 0) {
          console.log(`[TaskTracker] Commit ${commit.id} has no TASK ID. Logged as unlinked work.`);
          // Unlinked work handling if needed
        }

        for (const taskId of taskIds) {
          // Update status to In Progress
          this.updateTaskStatus(projectId, orgId, taskId, 'in_progress', {
            event: 'commit',
            sha: commit.id,
            message: commit.message
          });
        }
      }
    } else if (event === 'pull_request') {
      const pr = payload.pull_request;
      const action = payload.action;
      const combinedText = `${pr.title} ${pr.body}`;
      const taskIds = this.extractTaskIds(combinedText);

      if (taskIds.length === 0) {
        console.log(`[TaskTracker] PR #${pr.number} has no TASK ID.`);
      }

      for (const taskId of taskIds) {
        if (action === 'opened' || action === 'reopened') {
          this.updateTaskStatus(projectId, orgId, taskId, 'in_review', {
            event: 'pr_opened',
            prNumber: pr.number,
            url: pr.html_url
          });
        } else if (action === 'closed') {
          if (pr.merged && pr.merged_at) {
            this.updateTaskStatus(projectId, orgId, taskId, 'completed', {
              event: 'pr_merged',
              prNumber: pr.number,
              sha: pr.merge_commit_sha
            });
            // Enqueue validation
            await QueueService.enqueue('VALIDATE_PR_MERGE', {
              projectId,
              orgId,
              taskId,
              prNumber: pr.number,
              base: pr.base.sha,
              head: pr.head.sha
            });
          } else {
            this.updateTaskStatus(projectId, orgId, taskId, 'blocked', {
              event: 'pr_closed_unmerged',
              prNumber: pr.number
            });
          }
        }
      }
    } else if (event === 'pull_request_review') {
      // Optional: Handle PR review events
    }
  }

  static updateTaskStatus(projectId: string, orgId: string, taskId: string, status: string, metadata?: any) {
    // Check if task exists locally
    const task = db.prepare('SELECT id, firestoreId FROM tasks WHERE id = ? AND projectId = ? AND orgId = ?').get(taskId, projectId, orgId) as { id: string; firestoreId: string } | undefined;
    
    if (task) {
      db.prepare('UPDATE tasks SET status = ? WHERE id = ? AND orgId = ?').run(status, taskId, orgId);

      // Track timeline event
      db.prepare(`
        INSERT INTO task_activity (id, taskId, source, action, metadata, projectId, orgId)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(7),
        taskId,
        'github_webhook',
        metadata?.event || 'status_change',
        metadata ? JSON.stringify(metadata) : '{}',
        projectId,
        orgId
      );

      // We should also update firestore via a background job or direct call if we have firestore synced
      // Omitting firestore direct call here for simplicity, handled by sync engine conceptually.
    } else {
       console.log(`[TaskTracker] Task ${taskId} not found in DB for status update.`);
    }
  }

  static async validateMerge(projectId: string, orgId: string, taskId: string, prNumber: number, baseSha: string, headSha: string) {
    const { GithubService } = await import('../integrations/github.service.js');
    const { LlmService } = await import('./ai/llm.service.js');
    
    try {
      const prDiff = await GithubService.fetchPRDiff(projectId, orgId, prNumber);
      
      const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND projectId = ? AND orgId = ?').get(taskId, projectId, orgId) as any;
      if (!task) return;

      const prompt = `
        You are an expert technical QA and PM validating a task implementation based on a Pull Request diff.
        Task ID: ${taskId}
        Title: ${task.title}
        Description: ${task.description}
        
        <PR_Diff>
        ${prDiff}
        </PR_Diff>

        Verify if the implementation in the diff fully satisfies the task requirements.
        If yes, it is "verified".
        If incomplete or incorrect, it is "reopened" and provide a reason.
      `;

      const { Type } = await import('@google/genai');
      const result = await LlmService.generateStructured<any>(prompt, {
        type: Type.OBJECT,
        properties: {
          status: { type: Type.STRING, enum: ['verified', 'reopened'] },
          reason: { type: Type.STRING }
        },
        required: ['status', 'reason']
      });

      this.updateTaskStatus(projectId, orgId, taskId, result.status, {
        event: 'ai_validation',
        reason: result.reason,
        prNumber
      });
    } catch (e: any) {
      console.error(`[TaskTracker] Validation failed for task ${taskId}:`, e);
      // In case of failure, keep it completed but note validation failed
    }
  }
}

