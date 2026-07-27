import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';

export enum AutonomyLevel {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  FULL_AUTONOMY = 'FULL_AUTONOMY'
}

export class ControlService {
  static async calculateTrust(projectId: string, orgId: string) {
    // 1. Gather Inputs
    
    // Shadow accuracy
    const shadowReport = db.prepare('SELECT accuracy FROM shadow_vs_reality_report WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC LIMIT 1').get(projectId, orgId) as any;
    const shadowAcc = shadowReport ? shadowReport.accuracy : 0.5;

    // Simulation accuracy (mapping scenario B/D as proxies if available)
    const simReport = db.prepare(`SELECT accuracy FROM simulation_results WHERE scenario IN ('A', 'B', 'C', 'D') ORDER BY createdAt DESC LIMIT 1`).get() as any;
    const simAcc = simReport ? simReport.accuracy : 0.5;

    // Action acceptance rate
    const actions = db.prepare('SELECT status FROM action_log WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];
    const totalActions = actions.length;
    const acceptedCount = actions.filter(a => a.status === 'accepted' || a.status === 'executed').length;
    const rejectedCount = actions.filter(a => a.status === 'rejected').length;
    
    const acceptanceRate = totalActions > 0 ? (acceptedCount / (acceptedCount + rejectedCount || 1)) : 0.5;

    // NEW: Real-world outcome success rate
    const outcomes = db.prepare('SELECT successScore FROM action_outcomes WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];
    const avgOutcomeScore = outcomes.length > 0 
      ? outcomes.reduce((acc, o) => acc + o.successScore, 0) / (outcomes.length * 100) 
      : 0.5;

    // 2. Weighted Calculation
    // weights: shadow(30%), simulation(20%), feedback(20%), real-outcomes(30%)
    let trustScore = (shadowAcc * 0.3) + (simAcc * 0.2) + (acceptanceRate * 0.2) + (avgOutcomeScore * 0.3);
    
    // 3. Determine Level
    let level = AutonomyLevel.LOW;
    if (trustScore >= 0.9) level = AutonomyLevel.FULL_AUTONOMY;
    else if (trustScore >= 0.75) level = AutonomyLevel.HIGH;
    else if (trustScore >= 0.4) level = AutonomyLevel.MEDIUM;

    const metrics = {
      shadowAcc,
      simAcc,
      acceptanceRate,
      avgOutcomeScore,
      totalActions,
      acceptedCount,
      rejectedCount
    };

    // 4. Persistence
    db.prepare(`
      INSERT INTO project_trust (projectId, orgId, trustScore, autonomyLevel, lastCalculated, metrics)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
      ON CONFLICT(projectId) DO UPDATE SET
        trustScore = excluded.trustScore,
        autonomyLevel = excluded.autonomyLevel,
        lastCalculated = CURRENT_TIMESTAMP,
        metrics = excluded.metrics
    `).run(projectId, orgId, trustScore, level, JSON.stringify(metrics));

    return { trustScore, autonomyLevel: level, metrics };
  }

  static getTrustStatus(projectId: string, orgId: string) {
    const trust = db.prepare('SELECT * FROM project_trust WHERE projectId = ? AND orgId = ?').get(projectId, orgId) as any;
    if (!trust) {
       return { trustScore: 0, autonomyLevel: AutonomyLevel.LOW, metrics: {} };
    }
    return {
      ...trust,
      metrics: JSON.parse(trust.metrics || '{}')
    };
  }

  static canExecute(projectId: string, orgId: string, actionType: string) {
    const status = this.getTrustStatus(projectId, orgId);
    
    // SAFE ACTIONS can be auto-executed at HIGH+
    const safeActions = ["REPRIORITIZE", "REPORT_GENERATION", "REMINDER"];
    const isSafe = safeActions.includes(actionType);

    if (status.trustScore < 0.75) {
      return { allowed: false, reason: "Trust score too low (< 75%)" };
    }

    if (isSafe) {
       return { allowed: true, reason: "Safe action and high trust" };
    }

    // Unsafe actions (like REASSIGN_TASK) require FULL_AUTONOMY or manual override
    if (status.autonomyLevel === AutonomyLevel.FULL_AUTONOMY) {
       return { allowed: true, reason: "Full autonomy enabled" };
    }

    return { allowed: false, reason: "Risky action requires Full Autonomy (90%+)" };
  }
}
