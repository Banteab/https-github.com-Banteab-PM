import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import { AuditService, LogEventType, LogStatus } from './audit.service.js';
import { systemEvents } from './events.service.js';

export interface Job {
  id: string;
  type: string;
  payload: any;
  attempts: number;
  maxAttempts: number;
}

export class QueueService {
  private static isProcessing = false;

  static async enqueue(type: string, payload: any, options: { priority?: number; maxAttempts?: number; orgId?: string; projectId?: string; idempotencyKey?: string } = {}) {
    const orgId = options.orgId || payload.orgId;
    const projectId = options.projectId || payload.projectId;

    // Enforce orgId for non-system jobs
    if (!orgId && !type.startsWith('SYSTEM_')) {
       // We allow some flexibility if it's truly a global system job, but most should be scoped
    }

    // Adapter check: if Redis is configured, delegate.
    if (process.env.REDIS_URL && process.env.ENABLE_DISTRIBUTED_QUEUE === 'true') {
        const { DistributedQueueAdapter } = await import('./distributedQueue.adapter.js');
        await DistributedQueueAdapter.enqueue(type, payload, { ...options, orgId, projectId });
        return uuidv4(); 
    }

    const id = uuidv4();
    const idempotencyKey = (options as any).idempotencyKey || null;

    if (idempotencyKey) {
       const existingJob = db.prepare('SELECT id FROM job_queue WHERE idempotencyKey = ?').get(idempotencyKey) as { id: string } | undefined;
       if (existingJob) {
         console.log(`[QueueService] Duplicate job detected by idempotencyKey ${idempotencyKey}, skipping enqueue.`);
         return existingJob.id;
       }
    }
    
    // Deduplication check for commits
    if (type === 'PROCESS_GITHUB_COMMIT' && payload.sha && projectId) {
      const existingJob = db.prepare(`
        SELECT id FROM job_queue 
        WHERE type = ? AND payload LIKE ? AND status IN ('pending', 'processing', 'locked')
      `).get(type, `%${payload.sha}%`) as { id: string } | undefined;
      
      if (existingJob) {
        console.log(`[QueueService] Duplicate job detected for commit ${payload.sha}, skipping enqueue.`);
        return existingJob.id;
      }
    }

    db.prepare(`
      INSERT INTO job_queue (id, orgId, projectId, type, payload, priority, maxAttempts, idempotencyKey)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(idempotencyKey) DO NOTHING
    `).run(id, orgId || 'SYSTEM', projectId || null, type, JSON.stringify(payload), options.priority || 0, options.maxAttempts || 5, idempotencyKey);
    
    AuditService.logEvent({
      projectId: projectId,
      orgId: orgId || 'SYSTEM',
      eventType: LogEventType.QUEUE,
      status: LogStatus.PROCESSING,
      payload: { jobId: id, type, payload }
    });

    console.log(`[QueueService] Job enqueued: ${type} (${id}) for org ${orgId || 'SYSTEM'}`);
    
    systemEvents.emit('queue_ready');
    
    return id;
  }

  static async startWorker() {
    // Adapter check: if Redis is configured, delegate.
    if (process.env.REDIS_URL && process.env.ENABLE_DISTRIBUTED_QUEUE === 'true') {
        const { DistributedQueueAdapter } = await import('./distributedQueue.adapter.js');
        DistributedQueueAdapter.startWorker(async (type, payload) => {
            await this.executeJob(type, payload);
        });
        console.log("[QueueService] Distributed Queue Worker (BullMQ) Started");
        return;
    }

    // Connect event-driven processing
    systemEvents.on('queue_ready', () => {
      this.processJobs().catch(e => console.error("[QueueService] Event processing error:", e));
    });

    // Fallback polling for DLQ and retries
    setInterval(() => {
      this.processJobs().catch(console.error);
    }, 10000);

    // Verify webhooks every 3 hours
    setInterval(() => {
      this.enqueue('VERIFY_WEBHOOKS', {}).catch(console.error);
    }, 3 * 60 * 60 * 1000);

    console.log("[QueueService] Local SQLite Queue Worker Started");
  }

  static async processJobs() {
    if (this.isProcessing) return;
    this.isProcessing = true;
    const workerId = uuidv4();

    try {
      // First move anything that exceeded maxAttempts to DLQ
      db.prepare("UPDATE job_queue SET status = 'dead_letter' WHERE status = 'failed' AND attempts >= maxAttempts").run();

      // Also reset jobs that have been locked for too long (e.g., 5 mins) to handle worker crashes
      db.prepare("UPDATE job_queue SET status = 'pending', lockedBy = NULL, lockedAt = NULL WHERE status IN ('locked', 'processing') AND lockedAt < datetime('now', '-5 minute')").run();

      while (true) {
        // Atomic lock and fetch
        const jobData = db.prepare(`
          UPDATE job_queue 
          SET status = 'locked', lockedAt = CURRENT_TIMESTAMP, lockedBy = ? 
          WHERE id = (
            SELECT q.id FROM job_queue q
            LEFT JOIN organizations o ON q.orgId = o.id
            WHERE q.status IN ('pending', 'failed') AND q.attempts < q.maxAttempts 
            AND q.scheduledAt <= CURRENT_TIMESTAMP
            AND (o.status IS NULL OR o.status = 'ACTIVE') -- Enforcement: Skip jobs for non-active orgs
            ORDER BY q.priority DESC, q.createdAt ASC 
            LIMIT 1
          )
          RETURNING *
        `).get(workerId) as any;

        if (!jobData) break;

        // Mark as processing
        db.prepare("UPDATE job_queue SET status = 'processing', attempts = attempts + 1 WHERE id = ?").run(jobData.id);

        const payload = JSON.parse(jobData.payload);
        
        try {
          await this.executeJob(jobData.type, payload);
          
          // Mark as completed
          db.prepare("UPDATE job_queue SET status = 'completed', processedAt = CURRENT_TIMESTAMP WHERE id = ?").run(jobData.id);
          
          AuditService.logEvent({
            projectId: payload.projectId,
            orgId: payload.orgId || 'SYSTEM',
            eventType: LogEventType.QUEUE,
            status: LogStatus.SUCCESS,
            commitSha: payload.sha,
            payload: { jobId: jobData.id, type: jobData.type }
          });

          console.log(`[QueueService] Job completed: ${jobData.type} (${jobData.id})`);
        } catch (error: any) {
          console.error(`[QueueService] Job failed: ${jobData.type} (${jobData.id})`, error.message);
          
          // Exponential backoff: retry after 2^attempts * 30 seconds
          const backoffSeconds = Math.pow(2, jobData.attempts) * 30;
          const nextRetry = new Date(Date.now() + backoffSeconds * 1000).toISOString().replace('T', ' ').substring(0, 19);

          db.prepare("UPDATE job_queue SET status = 'failed', error = ?, scheduledAt = ? WHERE id = ?")
            .run(error.message, nextRetry, jobData.id);

          if (jobData.type === 'CREATE_GITHUB_ISSUE' && jobData.attempts >= jobData.maxAttempts) {
             const { TaskService: TS } = await import('./task.service.js');
             try {
               TS.updateTaskStatus(payload.taskId, 'failed_external_action', 'queue_github_worker_fatal');
             } catch(e) {}
          }
          
          AuditService.logEvent({
            projectId: payload.projectId,
            orgId: payload.orgId || 'SYSTEM',
            eventType: LogEventType.QUEUE,
            status: LogStatus.FAILURE,
            commitSha: payload.sha,
            error: error.message,
            payload: { jobId: jobData.id, type: jobData.type, attempts: jobData.attempts + 1 }
          });
        }
      }
    } finally {
      this.isProcessing = false;
      AuditService.updateHealth('QueueProcessor', 'healthy', { lastRun: new Date().toISOString() });
    }
  }

  static async replayJob(jobId: string) {
    const job = db.prepare('SELECT * FROM job_queue WHERE id = ?').get(jobId) as any;
    if (!job) throw new Error("Job not found");

    db.prepare("UPDATE job_queue SET status = 'pending', attempts = 0, scheduledAt = CURRENT_TIMESTAMP WHERE id = ?").run(jobId);
    
    db.prepare(`
      INSERT INTO replay_log (id, originalJobId, projectId, orgId, status)
      VALUES (?, ?, ?, ?, ?)
    `).run(uuidv4(), jobId, 'REPLAY', 'REPLAY', 'PROCESSING');

    this.processJobs().catch(console.error);
    return { success: true, message: "Job scheduled for replay" };
  }

  private static async executeJob(type: string, payload: any) {
    switch (type) {
      case 'CREATE_GITHUB_ISSUE':
        const { GithubService } = await import('../integrations/github.service.js');
        const { TaskService: TS } = await import('./task.service.js');
        
        try {
          await GithubService.pushTaskToGithub(payload.projectId, payload.orgId, payload.taskId);
          // Transition state upon success
          TS.updateTaskStatus(payload.taskId, 'in_progress', 'queue_github_worker');
        } catch (error: any) {
          console.error(`[QueueService] CREATE_GITHUB_ISSUE failed for taskId: ${payload.taskId}`);
          // On max attempts reached we should ideally update task to 'failed_external_action'.
          // However, the current executeJob doesn't know if this is the final attempt here.
          // We throw so exponential backoff happens.
          throw error;
        }
        break;

      case 'UPDATE_REPO_INTELLIGENCE':
        const { RepoIntelligenceService } = await import('./repoIntelligence.service.js');
        await RepoIntelligenceService.buildProjectMap(payload.projectId, payload.repoUrl, payload.orgId);
        break;

      case 'SEND_TELEGRAM_NOTIFICATION':
        try {
          if (payload.type === 'ANSWER_CALLBACK') {
            await fetch(`https://api.telegram.org/bot${payload.token}/answerCallbackQuery`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ callback_query_id: payload.callbackQueryId, text: payload.statusMessage })
            });
            
            await fetch(`https://api.telegram.org/bot${payload.token}/editMessageText`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: payload.chatId,
                message_id: payload.messageId,
                text: payload.originalText + `\n\n${payload.statusMessage}`,
                reply_markup: { inline_keyboard: [] }
              })
            });
          } else if (payload.type === 'SEND_MESSAGE_SIMPLE') {
            await fetch(`https://api.telegram.org/bot${payload.token}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: payload.chatId,
                text: payload.text,
                parse_mode: 'HTML'
              })
            });
          } else if (payload.type === 'SEND_MESSAGE') {
            await fetch(`https://api.telegram.org/bot${payload.token}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: payload.chatId,
                text: payload.text,
                parse_mode: 'HTML',
                reply_markup: {
                  inline_keyboard: [
                    [
                      { text: '✅ Approve', callback_data: `approve_${payload.taskId}` },
                      { text: '❌ Reject', callback_data: `reject_${payload.taskId}` }
                    ]
                 ]
               }
             })
           });
          }

          db.prepare(`
            INSERT INTO external_action_logs (id, projectId, orgId, actionId, service, endpoint, payload, responseCode, error)
            VALUES (?, 'SYSTEM', 'SYSTEM', ?, 'telegram', 'POST /sendMessage', ?, 200, NULL)
          `).run(require('uuid').v4(), payload.taskId || 'none', JSON.stringify({ type: payload.type }));

        } catch (e: any) {
          db.prepare(`
            INSERT INTO external_action_logs (id, projectId, orgId, actionId, service, endpoint, payload, responseCode, error)
            VALUES (?, 'SYSTEM', 'SYSTEM', ?, 'telegram', 'POST /sendMessage', ?, 500, ?)
          `).run(require('uuid').v4(), payload.taskId || 'none', JSON.stringify({ type: payload.type }), e.message);
          throw e; // for retry
        }
        break;

      case 'PROCESS_GITHUB_COMMIT':
        const { TaskMatchingEngine } = await import('./ai/matching.service.js');
        const { TaskUpdateService } = await import('./taskUpdate.service.js');
        
        // Final deduplication check before execution
        const isProcessed = db.prepare('SELECT processed FROM commit_log WHERE commitSha = ? AND projectId = ?')
          .get(payload.sha, payload.projectId) as any;
        
        if (isProcessed?.processed) {
          console.log(`[QueueService] Commit ${payload.sha} already processed, skipping execution.`);
          return;
        }

        const match = await TaskMatchingEngine.processCommit(payload.projectId, payload.orgId, {
          sha: payload.sha,
          message: payload.message,
          author: payload.author
        });

        if (match) {
          await TaskUpdateService.applyCommitMatch(payload.orgId, payload.projectId, payload.sha, match);
        }
        break;

      case 'VALIDATE_PR_MERGE':
        const { TaskTrackerModule } = await import('./taskTrackerModule.js');
        await TaskTrackerModule.validateMerge(payload.projectId, payload.orgId, payload.taskId, payload.prNumber, payload.base, payload.head);
        break;

      case 'SYNC_COMMITS':
        try {
          const GithubSrv = (await import('../integrations/github.service.js')).GithubService;
          await GithubSrv.fetchCommits(payload.projectId, payload.orgId);
          db.prepare('UPDATE projects SET commitsSynced = 1, syncStatus = "PARTIAL_READY" WHERE id = ?').run(payload.projectId);
        } catch (e: any) {
          db.prepare('UPDATE projects SET syncStatus = "FAILED", syncError = ? WHERE id = ?').run(e.message, payload.projectId);
        }
        break;
      
      case 'SYNC_REPO_TREE':
        try {
          const GhSrv2 = (await import('../integrations/github.service.js')).GithubService;
          await GhSrv2.fetchRepositoryTree(payload.projectId, payload.orgId);
          db.prepare('UPDATE projects SET repoTreeBuilt = 1 WHERE id = ?').run(payload.projectId);
        } catch (e: any) {
          db.prepare('UPDATE projects SET syncStatus = "FAILED", syncError = ? WHERE id = ?').run(e.message, payload.projectId);
        }
        break;
        
      case 'BUILD_REPO_INTELLIGENCE':
        try {
          const RepoIntSrv = (await import('./repoIntelligence.service.js')).RepoIntelligenceService;
          const prj = db.prepare('SELECT repoUrl, telegramChatId FROM projects WHERE id = ?').get(payload.projectId) as any;
          if (prj && prj.repoUrl) {
             await RepoIntSrv.buildProjectMap(payload.projectId, prj.repoUrl, payload.orgId);
             // Completed sync -> update status to READY
             db.prepare(`UPDATE projects SET intelligenceBuilt = 1, syncStatus = 'READY', lastSyncAt = CURRENT_TIMESTAMP WHERE id = ?`).run(payload.projectId);
             
             if (prj.telegramChatId) {
               const token = process.env.TELEGRAM_BOT_TOKEN;
               if (token) {
                 await this.enqueue('SEND_TELEGRAM_NOTIFICATION', {
                   type: 'SEND_MESSAGE_SIMPLE',
                   chatId: prj.telegramChatId,
                   token: token,
                   text: '✅ Repository connected and analyzed. You can now send tasks via Telegram.'
                 });
               }
             }
          }
        } catch (e: any) {
          db.prepare('UPDATE projects SET syncStatus = "FAILED", syncError = ? WHERE id = ?').run(e.message, payload.projectId);
        }
        break;
      
      case 'VERIFY_WEBHOOKS':
        try {
           const GhSrv = (await import('../integrations/github.service.js')).GithubService;
           const projects = db.prepare('SELECT id, orgId, webhookId FROM projects WHERE webhookId IS NOT NULL AND status != "deleted"').all() as any[];
           for (const p of projects) {
             const isValid = await GhSrv.verifyWebhookHealth(p.id, p.orgId);
             if (!isValid) {
                // If invalid, try repairing it maybe? Or just mark as failed
                db.prepare('UPDATE projects SET webhookRegistered = 0, syncError = ? WHERE id = ?').run('Webhook integration failed verification', p.id);
             }
           }
        } catch (e: any) {
           console.error('[Verify_Webhooks] error:', e);
        }
        break;

      case 'SCAN_REPOSITORY':
        try {
          const { AnalysisService } = await import('./ai/analysis.service.js');
          const { GithubService } = await import('../integrations/github.service.js');
          const codebaseContext = await GithubService.fetchRepositoryCode(payload.projectId, payload.orgId);
          await AnalysisService.analyzeRepositoryCode(payload.projectId, payload.orgId, codebaseContext);
          
          db.prepare('UPDATE projects SET intelligenceBuilt = 1, lastSyncAt = CURRENT_TIMESTAMP WHERE id = ?').run(payload.projectId);
        } catch (e: any) {
          console.error('[SCAN_REPOSITORY] Error:', e);
          db.prepare('UPDATE projects SET syncError = ? WHERE id = ?').run(e.message, payload.projectId);
          throw e; // for retry
        }
        break;

      default:
        console.warn(`[QueueService] Unknown job type: ${type}`);
    }
  }
}
