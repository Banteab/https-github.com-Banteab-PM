import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';

export enum RiskLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL'
}

export interface RiskFactor {
  type: string;
  severity: number;
  description: string;
}

export class RiskEngine {
  static async evaluateProject(projectId: string, orgId: string) {
    const factors: RiskFactor[] = [];
    
    // 1. Detect failed retries in the last 24h
    const failedJobs = db.prepare(`
      SELECT COUNT(*) as count FROM job_queue 
      WHERE projectId = ? AND orgId = ? AND status = 'failed' AND updatedAt > datetime('now', '-1 day')
    `).get(projectId, orgId) as { count: number };
    
    if (failedJobs.count > 10) {
      factors.push({ type: 'EXECUTION_FAILURES', severity: 0.8, description: 'High frequency of queue task failures detected.' });
    }

    // 2. Detect "Hot Modules" (files changed frequently)
    const hotFiles = db.prepare(`
      SELECT JSON_EXTRACT(affectedFiles, '$') as files FROM tasks 
      WHERE projectId = ? AND orgId = ? AND status = 'completed' AND updatedAt > datetime('now', '-7 days')
    `).all(projectId, orgId) as { files: string }[];
    
    const fileCounters: Record<string, number> = {};
    hotFiles.forEach(row => {
        try {
            const files = JSON.parse(row.files);
            if (Array.isArray(files)) {
                files.forEach((f: string) => fileCounters[f] = (fileCounters[f] || 0) + 1);
            }
        } catch(e) {}
    });

    const problematicFiles = Object.entries(fileCounters).filter(([_, count]) => count > 5);
    if (problematicFiles.length > 0) {
       factors.push({ type: 'HOT_MODULES', severity: 0.5, description: `${problematicFiles.length} files are experiencing high churn.` });
    }

    // 3. Unresolved blockers
    const blockers = db.prepare(`
       SELECT COUNT(*) as count FROM tasks 
       WHERE projectId = ? AND orgId = ? AND status = 'blocked'
    `).get(projectId, orgId) as { count: number };
    
    if (blockers.count > 3) {
       factors.push({ type: 'UNRESOLVED_BLOCKERS', severity: 0.6, description: `${blockers.count} tasks are currently stalled.` });
    }

    // Calculate total score
    const totalScore = factors.reduce((acc, f) => acc + f.severity, 0);
    let level = RiskLevel.LOW;
    if (totalScore > 2.0) level = RiskLevel.CRITICAL;
    else if (totalScore > 1.2) level = RiskLevel.HIGH;
    else if (totalScore > 0.5) level = RiskLevel.MEDIUM;

    // Persist
    db.prepare(`
      INSERT INTO project_risk_metrics (id, orgId, projectId, riskLevel, score, factors)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET riskLevel=excluded.riskLevel, score=excluded.score, factors=excluded.factors, updatedAt=CURRENT_TIMESTAMP
    `).run(
      projectId, // Using projectId as ID for singleton metrics per project
      orgId,
      projectId,
      level,
      totalScore,
      JSON.stringify(factors)
    );

    return { level, score: totalScore, factors };
  }
}
