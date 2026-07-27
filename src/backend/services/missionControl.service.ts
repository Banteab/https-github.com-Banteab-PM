import { db } from '../db.js';
import { RiskEngine, RiskLevel } from './ai/risk.engine.js';
import { StaleExecutionDetector } from './ai/execution.detector.js';
import { AttentionEngine } from './attention.engine.js';
import { MemoryService } from './ai/memory.service.js';
import { ReliabilityService } from './reliability.service.js';
import { ReflectionEngine } from './ai/reflection.service.js';

export class MissionControlService {
  static async getOperationalContext(projectId: string, orgId: string) {
    // 1. Get Risk State
    const risk = await RiskEngine.evaluateProject(projectId, orgId);
    
    // 2. Get Stale Work
    const stale = StaleExecutionDetector.findStaleTasks(orgId).filter(t => {
        const task = db.prepare('SELECT projectId FROM tasks WHERE id = ?').get(t.taskId) as any;
        return task?.projectId === projectId;
    });

    // 3. Get Active Queue Load
    const activeJobs = db.prepare(`
      SELECT count(*) as count FROM job_queue 
      WHERE projectId = ? AND orgId = ? AND status IN ('pending', 'processing', 'locked')
    `).get(projectId, orgId) as { count: number };

    // 4. Recent AI Operations (Last 10)
    const aiOps = db.prepare(`
      SELECT entityId, entityType, thoughtProcess, confidence, createdAt 
      FROM ai_reasoning_logs 
      WHERE orgId = ? AND entityId IN (SELECT id FROM tasks WHERE projectId = ?)
      ORDER BY createdAt DESC LIMIT 10
    `).all(orgId, projectId);

    // 5. Attention Signals
    const attentionSignals = await AttentionEngine.getSignals(projectId, orgId);

    // 6. Memory & Insights
    const recentModules = (risk?.factors || []).map(f => f.type).filter(t => t && (t.includes('/') || t.includes('.')));
    const historicalInsights = MemoryService.getInsights(projectId, recentModules);

    // 7. Reliability Score
    const reliability = ReliabilityService.getScore(projectId, orgId);

    // 8. Workspace Reflection (Phase 9)
    const reflection = ReflectionEngine.getLatestReflection(orgId, projectId);

    // 9. System Health
    const health = {
        workerStatus: 'HEALTHY',
        lastIntergrityCheck: new Date().toISOString(),
        loadFactor: activeJobs.count > 50 ? 'CRITICAL' : activeJobs.count > 20 ? 'HIGH' : 'NORMAL',
        reliability,
        reflection: reflection?.pattern
    };

    return {
      projectId,
      risk,
      staleWork: stale,
      activeLoad: activeJobs.count,
      aiActivity: aiOps,
      attentionSignals,
      historicalInsights,
      health
    };
  }
}
