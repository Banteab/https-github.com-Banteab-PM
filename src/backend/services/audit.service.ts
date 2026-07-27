import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export enum LogEventType {
  WEBHOOK = 'WEBHOOK',
  QUEUE = 'QUEUE',
  AI_MATCHING = 'AI_MATCHING',
  TASK_UPDATE = 'TASK_UPDATE',
  SYSTEM = 'SYSTEM'
}

export enum LogStatus {
  SUCCESS = 'SUCCESS',
  FAILURE = 'FAILURE',
  RETRY = 'RETRY',
  DUPLICATE = 'DUPLICATE',
  PROCESSING = 'PROCESSING'
}

export class AuditService {
  static logEvent(data: {
    projectId?: string;
    orgId: string;
    eventType: LogEventType;
    status: LogStatus;
    commitSha?: string;
    payload?: any;
    error?: string;
  }) {
    const id = uuidv4();
    try {
      db.prepare(`
        INSERT INTO system_logs (id, projectId, orgId, eventType, status, commitSha, payload, error)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.projectId || null,
        data.orgId,
        data.eventType,
        data.status,
        data.commitSha || null,
        data.payload ? JSON.stringify(data.payload) : null,
        data.error || null
      );
    } catch (err) {
      console.error("[AuditService] Failed to log event:", err);
    }
    return id;
  }

  static logAiDecision(data: {
    projectId: string;
    orgId: string;
    commitSha?: string;
    inputData: any;
    matchResult?: any;
    rawResponse?: string;
    reasoning?: string;
    confidence?: number;
  }) {
    const id = uuidv4();
    try {
      db.prepare(`
        INSERT INTO ai_audit_log (id, projectId, orgId, commitSha, inputData, matchResult, rawResponse, reasoning, confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        data.projectId,
        data.orgId,
        data.commitSha || null,
        JSON.stringify(data.inputData),
        data.matchResult ? JSON.stringify(data.matchResult) : null,
        data.rawResponse || null,
        data.reasoning || null,
        data.confidence || 0
      );
    } catch (err) {
      console.error("[AuditService] Failed to log AI decision:", err);
    }
    return id;
  }

  static updateHealth(serviceName: string, status: 'healthy' | 'unhealthy' | 'degraded', metrics: any = {}) {
    try {
      const existing = db.prepare('SELECT id FROM system_health WHERE serviceName = ?').get(serviceName);
      if (existing) {
        db.prepare('UPDATE system_health SET status = ?, metrics = ?, updatedAt = CURRENT_TIMESTAMP WHERE serviceName = ?')
          .run(status, JSON.stringify(metrics), serviceName);
      } else {
        db.prepare('INSERT INTO system_health (id, serviceName, status, metrics) VALUES (?, ?, ?, ?)')
          .run(uuidv4(), serviceName, status, JSON.stringify(metrics));
      }
    } catch (err) {
      console.error("[AuditService] Failed to update health:", err);
    }
  }

  static getHealth() {
    return db.prepare('SELECT * FROM system_health').all();
  }
}
