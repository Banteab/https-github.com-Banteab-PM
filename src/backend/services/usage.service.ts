import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export enum MetricType {
  COMMITS_PROCESSED = 'commits_processed',
  AI_CALLS = 'ai_calls',
  TASKS_UPDATED = 'tasks_updated',
  WEBHOOKS_RECEIVED = 'webhooks_received'
}

export class UsageService {
  static trackMetric(orgId: string, metric: MetricType, increment = 1) {
    const period = new Date().toISOString().substring(0, 7); // YYYY-MM
    try {
      db.prepare(`
        INSERT INTO org_usage_metrics (id, orgId, metricName, value, period)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(orgId, metricName, period) DO UPDATE SET
          value = value + EXCLUDED.value,
          updatedAt = CURRENT_TIMESTAMP
      `).run(uuidv4(), orgId, metric, increment, period);
    } catch (err) {
      console.error("[UsageService] Failed to track metric:", err);
    }
  }

  static getOrgUsage(orgId: string) {
    const period = new Date().toISOString().substring(0, 7);
    return db.prepare('SELECT * FROM org_usage_metrics WHERE orgId = ? AND period = ?').all(orgId, period);
  }

  static getPlanLimits(plan: string) {
    const limits: Record<string, any> = {
      free: { commits: 100, aiCalls: 50, projects: 2, priority: 10 },
      pro: { commits: 5000, aiCalls: 2000, projects: 20, priority: 5 },
      enterprise: { commits: Infinity, aiCalls: Infinity, projects: Infinity, priority: 1 }
    };
    return limits[plan] || limits.free;
  }

  static async checkLimit(orgId: string, metric: MetricType) {
    const org = db.prepare('SELECT plan FROM organizations WHERE id = ?').get(orgId) as any;
    if (!org) return true;

    const limits = this.getPlanLimits(org.plan);
    const usage = this.getOrgUsage(orgId) as any[];
    
    let limitValue = Infinity;
    if (metric === MetricType.COMMITS_PROCESSED) limitValue = limits.commits;
    if (metric === MetricType.AI_CALLS) limitValue = limits.aiCalls;

    const currentUsage = usage.find(u => u.metricName === metric)?.value || 0;
    
    if (currentUsage >= limitValue) {
      throw new Error(`Usage limit exceeded for ${metric}. Upgrade to Pro for higher limits.`);
    }

    return true;
  }
}
