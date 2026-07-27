import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { eventBus, SystemEvents } from '../services/eventBus.service.js';

export class SystemController {
  static async sse(req: AuthenticatedRequest, res: Response) {
    // 1. Manually resolve context if middleware was bypassed or for EventSource browser compatibility
    let orgId = req.tenant?.orgId;
    
    if (!orgId) {
      const token = req.query.token as string;
      if (token) {
        try {
          const { admin } = await import('../lib/firebase-admin.js');
          const decoded = await admin.auth().verifyIdToken(token);
          const headerOrgId = req.query.orgId as string;
          if (headerOrgId) {
            const { db } = await import('../db.js');
            const membership = db.prepare('SELECT * FROM memberships WHERE userId = ? AND orgId = ?').get(decoded.uid, headerOrgId) as any;
            if (membership) {
              orgId = headerOrgId;
            }
          }
        } catch (e) {}
      }
    }

    if (!orgId) {
      return res.status(401).end();
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });

    res.write('retry: 10000\n\n');

    const sendEvent = (event: string, data: any) => {
      // Enforcement: Only send if data belongs to this org
      if (data.orgId && data.orgId !== orgId) return;
      
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Subscriptions
    const onTaskUpdated = (data: any) => sendEvent('TASK_UPDATED', data);
    const onProgressUpdated = (data: any) => sendEvent('PROGRESS_UPDATED', data);
    const onCommitReceived = (data: any) => sendEvent('COMMIT_RECEIVED', data);
    const onAiActivity = (data: any) => sendEvent('AI_ACTIVITY', data);

    eventBus.onTyped(SystemEvents.TASK_UPDATED, onTaskUpdated);
    eventBus.onTyped(SystemEvents.PROGRESS_UPDATED, onProgressUpdated);
    eventBus.onTyped(SystemEvents.COMMIT_RECEIVED, onCommitReceived);
    eventBus.onTyped('AI_ACTIVITY' as any, onAiActivity);

    // Heartbeat
    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 30000);

    req.on('close', () => {
      clearInterval(heartbeat);
      eventBus.off(SystemEvents.TASK_UPDATED, onTaskUpdated);
      eventBus.off(SystemEvents.PROGRESS_UPDATED, onProgressUpdated);
      eventBus.off(SystemEvents.COMMIT_RECEIVED, onCommitReceived);
      eventBus.off('AI_ACTIVITY' as any, onAiActivity);
    });
  }

  static async getHealth(req: Request, res: Response) {
    const { AuditService } = await import('../services/audit.service.js');
    const health = AuditService.getHealth();
    
    // Additional metrics
    const { db } = await import('../db.js');
    const queueStats = db.prepare(`
      SELECT status, count(*) as count 
      FROM job_queue 
      GROUP BY status
    `).all();

    const aiSuccessRate = db.prepare(`
      SELECT status, count(*) as count 
      FROM system_logs 
      WHERE eventType = 'AI_MATCHING' 
      GROUP BY status
    `).all();

    res.json({
      status: 'ok',
      health,
      queueStats,
      aiSuccessRate,
      timestamp: new Date().toISOString()
    });
  }

  static async getLogs(req: Request, res: Response) {
    const { db } = await import('../db.js');
    const { projectId } = req.query;
    
    let query = 'SELECT * FROM system_logs';
    const params = [];
    
    if (projectId) {
      query += ' WHERE projectId = ?';
      params.push(projectId);
    }
    
    query += ' ORDER BY createdAt DESC LIMIT 100';
    
    const logs = db.prepare(query).all(...params);
    res.json(logs);
  }

  static async getAiAudit(req: Request, res: Response) {
    const { db } = await import('../db.js');
    const { projectId } = req.query;
    
    let query = 'SELECT * FROM ai_audit_log';
    const params = [];
    
    if (projectId) {
      query += ' WHERE projectId = ?';
      params.push(projectId);
    }
    
    query += ' ORDER BY createdAt DESC LIMIT 50';
    
    const audit = db.prepare(query).all(...params);
    res.json(audit);
  }

  static async replayJob(req: Request, res: Response) {
    const { jobId } = req.body;
    if (!jobId) return res.status(400).json({ error: 'jobId is required' });

    try {
      const { QueueService } = await import('../services/queue.service.js');
      const result = await QueueService.replayJob(jobId);
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }
}
