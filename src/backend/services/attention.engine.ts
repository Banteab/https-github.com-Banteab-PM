import { db } from '../db.js';
import { OperationalPersonaService } from './ai/persona.service.js';

export enum AttentionLevel {
  CRITICAL = 'CRITICAL',     // Production failures, deadlocks, AI uncertainty spikes
  IMPORTANT = 'IMPORTANT',   // Blocked tasks, PRs awaiting review, hot module churn
  ACTIVE = 'ACTIVE',         // Ongoing execution, routine commits
  BACKGROUND = 'BACKGROUND', // Sync jobs, repo scans, telemetry
  SILENT = 'SILENT'          // Housekeeping, successful retries
}

export interface AttentionSignal {
  id: string;
  level: AttentionLevel;
  type: string;
  sourceId: string;
  summary: string;
  metadata?: any;
  timestamp: string;
}

export class AttentionEngine {
  /**
   * Evaluates current workspace signals and categorizes them by priority.
   */
  static async getSignals(projectId: string, orgId: string): Promise<AttentionSignal[]> {
    const signals: AttentionSignal[] = [];

    // 1. CRITICAL: Production/Execution Failures & Deadlocks
    const failures = db.prepare(`
      SELECT id, title, updatedAt FROM tasks 
      WHERE projectId = ? AND orgId = ? AND status = 'blocked'
    `).all(projectId, orgId) as any[];

    failures.forEach(f => {
      signals.push({
        id: `sig_${f.id}`,
        level: AttentionLevel.CRITICAL,
        type: 'EXECUTION_BLOCKED',
        sourceId: f.id,
        summary: OperationalPersonaService.refine(`Execution stalled for ${f.title}. Manual verification required.`),
        timestamp: f.updatedAt
      });
    });

    // 2. IMPORTANT: High Churn / Hot Modules
    // (Logic borrowed from RiskEngine but refined for attention)
    const hotFiles = db.prepare(`
      SELECT factors FROM project_risk_metrics 
      WHERE projectId = ? AND orgId = ?
    `).get(projectId, orgId) as { factors: string } | undefined;

    if (hotFiles && hotFiles.factors) {
      try {
        const factors = JSON.parse(hotFiles.factors);
        if (Array.isArray(factors)) {
          factors.filter((f: any) => f && f.severity > 0.5).forEach((f: any) => {
            signals.push({
              id: `sig_risk_${Math.random().toString(36).substr(2, 9)}`,
              level: AttentionLevel.IMPORTANT,
              type: 'RISK_DETECTION',
              sourceId: projectId,
              summary: OperationalPersonaService.refine(f.description || 'Risk factor detected'),
              timestamp: new Date().toISOString()
            });
          });
        }
      } catch (e) {
        console.warn('[AttentionEngine] Error parsing risk factors:', e);
      }
    }

    // 3. IMPORTANT: AI Uncertainty
    const uncertaintyUpdates = db.prepare(`
      SELECT entityId, thoughtProcess, confidence, createdAt FROM ai_reasoning_logs
      WHERE orgId = ? AND confidence < 0.6
      ORDER BY createdAt DESC LIMIT 5
    `).all(orgId) as any[];

    uncertaintyUpdates.forEach(u => {
      signals.push({
        id: `sig_ai_${u.entityId}`,
        level: AttentionLevel.IMPORTANT,
        type: 'AI_UNCERTAINTY_SPIKE',
        sourceId: u.entityId,
        summary: OperationalPersonaService.refine(`Low AI confidence detected in execution pathway. Review thought process.`),
        metadata: { thoughtProcess: u.thoughtProcess },
        timestamp: u.createdAt
      });
    });

    // 4. ACTIVE: Recent Commits & Moves (Ambient)
    const recentActivity = db.prepare(`
        SELECT id, title, updatedAt, status FROM tasks
        WHERE projectId = ? AND orgId = ? AND status = 'in_progress'
        LIMIT 5
    `).all(projectId, orgId) as any[];

    recentActivity.forEach(a => {
        signals.push({
            id: `sig_active_${a.id}`,
            level: AttentionLevel.ACTIVE,
            type: 'OPERATIONAL_MOVE',
            sourceId: a.id,
            summary: `Active development on: ${a.title}`,
            timestamp: a.updatedAt
        });
    });

    return signals.sort((a, b) => {
        const priority = { CRITICAL: 0, IMPORTANT: 1, ACTIVE: 2, BACKGROUND: 3, SILENT: 4 };
        return priority[a.level] - priority[b.level];
    });
  }
}
