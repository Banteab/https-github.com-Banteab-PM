import { db } from '../db.js';

export interface ReliabilityState {
  score: number; // 0-100
  factors: {
    webhooks: 'STABLE' | 'DEGRADED' | 'DOWN';
    syncLag: number; // minutes
    retryHealth: number; // ratio
    activeIncidents: number;
  };
}

export class ReliabilityService {
  /**
   * Calculates the operational reliability score for a workspace.
   */
  static getScore(projectId: string, orgId: string): ReliabilityState {
    // 1. Check Job Retry Health
    const recentJobs = db.prepare(`
        SELECT count(*) as total, sum(CASE WHEN attempts > 1 THEN 1 ELSE 0 END) as retries
        FROM job_queue 
        WHERE projectId = ? AND orgId = ? AND createdAt > datetime('now', '-24 hours')
    `).get(projectId, orgId) as { total: number, retries: number };

    const retryRatio = recentJobs.total > 0 ? (recentJobs.retries / recentJobs.total) : 0;
    
    // 2. Check Sync Lag
    const project = db.prepare('SELECT lastSyncAt FROM projects WHERE id = ?').get(projectId) as { lastSyncAt: string } | undefined;
    let syncLag = 0;
    if (project?.lastSyncAt) {
        syncLag = Math.floor((Date.now() - new Date(project.lastSyncAt).getTime()) / (1000 * 60));
    }

    // 3. Base Score Calculation
    let score = 100;
    score -= Math.min(30, retryRatio * 100);
    score -= Math.min(20, syncLag > 60 ? 20 : syncLag > 10 ? 5 : 0);
    
    // 4. Webhook Health (Mocking detection for now)
    const webhookStatus: 'STABLE' | 'DEGRADED' | 'DOWN' = syncLag > 240 ? 'DOWN' : syncLag > 30 ? 'DEGRADED' : 'STABLE';

    return {
      score: Math.round(Math.max(0, score)),
      factors: {
        webhooks: webhookStatus,
        syncLag,
        retryHealth: 1 - retryRatio,
        activeIncidents: 0 // Placeholder
      }
    };
  }
}
