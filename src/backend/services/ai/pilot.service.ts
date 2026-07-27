import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';

export class PilotService {
  static getPilotReport(projectId: string, orgId: string) {
    const actions = db.prepare('SELECT * FROM action_log WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];
    const externalSyncs = db.prepare('SELECT * FROM external_sync_log WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];
    
    const totalSuggested = actions.length;
    const acceptedOrExecuted = actions.filter(a => a.status === 'accepted' || a.status === 'executed').length;
    const adoptionRateReal = totalSuggested > 0 ? (acceptedOrExecuted / totalSuggested) : 0;

    // Decision Latency (in minutes)
    const latencies = actions
      .filter(a => a.status === 'executed' || a.status === 'accepted')
      .map(a => {
        const start = new Date(a.createdAt).getTime();
        const end = new Date(a.updatedAt).getTime();
        return (end - start) / (1000 * 60);
      });
    
    const avgLatency = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;

    // Workflow Replacement Score
    // Ratio of AI-driven actions vs total "interventions" (AI Actions + External Syncs)
    const totalInterventions = acceptedOrExecuted + externalSyncs.length;
    const workflowReplacementScore = totalInterventions > 0 ? (acceptedOrExecuted / totalInterventions) : 0;

    // Trust Shift Curve (Daily Adoption Rate)
    const dailyStats = db.prepare(`
      SELECT 
        date(createdAt) as day,
        COUNT(*) as total,
        SUM(CASE WHEN status IN ('accepted', 'executed') THEN 1 ELSE 0 END) as adopted
      FROM action_log 
      WHERE projectId = ? AND orgId = ?
      GROUP BY day
      ORDER BY day ASC
    `).all(projectId, orgId) as any[];

    const trustShiftCurve = dailyStats.map(s => ({
      day: s.day,
      rate: s.total > 0 ? (s.adopted / s.total) : 0
    }));

    // Strategic Recommendation
    let recommendation = "Adjust: System is being used alongside old tools. Focus on reducing external sync triggers.";
    if (workflowReplacementScore > 0.7 && adoptionRateReal > 0.6) {
      recommendation = "Scale: System is successfully replacing coordination behavior.";
    } else if (workflowReplacementScore < 0.3) {
      recommendation = "Stop: Team is bypassing the system entirely.";
    }

    return {
      projectId,
      adoption_rate_real: adoptionRateReal,
      workflow_replacement_score: workflowReplacementScore,
      avg_decision_latency_minutes: avgLatency,
      trust_shift_curve: trustShiftCurve,
      external_sync_count: externalSyncs.length,
      recommendation
    };
  }

  static async logExternalSync(projectId: string, orgId: string, data: { type: string, description: string, resolvedIssue: string, durationMinutes: number }) {
    db.prepare(`
      INSERT INTO external_sync_log (id, projectId, orgId, type, description, resolvedIssue, durationMinutes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), projectId, orgId, data.type, data.description, data.resolvedIssue, data.durationMinutes);
  }
}
