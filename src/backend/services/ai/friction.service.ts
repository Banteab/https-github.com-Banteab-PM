import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';

export class FrictionService {
  static async logFriction(projectId: string, orgId: string, data: {
    actionId?: string;
    clickCount: number;
    timeToActionSeconds: number;
    leftSystemForExternal: boolean;
  }) {
    db.prepare(`
      INSERT INTO friction_log (id, projectId, orgId, actionId, clickCount, timeToActionSeconds, leftSystemForExternal)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), projectId, orgId, data.actionId || null, data.clickCount, data.timeToActionSeconds, data.leftSystemForExternal ? 1 : 0);

    // If friction is high, auto-suggest improvements
    if (data.clickCount > 3 || data.timeToActionSeconds > 60 || data.leftSystemForExternal) {
      await this.suggestImprovement(projectId, orgId, data);
    }
  }

  private static async suggestImprovement(projectId: string, orgId: string, data: any) {
    let type = 'SPEED';
    let reason = 'High click count detected.';
    let suggestion = 'Simplify this multi-step decision into a single-click action.';

    if (data.leftSystemForExternal) {
      type = 'MISSING_FEATURE';
      reason = 'User left the system before taking action.';
      suggestion = 'The user might be coordinating elsewhere. Internalize the missing discussion or approval context.';
    } else if (data.timeToActionSeconds > 60) {
      type = 'FAMILIARITY';
      reason = 'High time to action.';
      suggestion = 'Framing might be too complex. Use the "MINIMAL" presentation style for this user.';
    }

    db.prepare(`
      INSERT INTO friction_improvements (id, projectId, orgId, type, reason, systemImprovementSuggestion)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), projectId, orgId, type, reason, suggestion);
  }

  static getFrictionReport(projectId: string, orgId: string) {
    const logs = db.prepare('SELECT * FROM friction_log WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];
    const improvements = db.prepare('SELECT * FROM friction_improvements WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];

    const avgClicks = logs.length > 0 ? (logs.reduce((sum, l) => sum + l.clickCount, 0) / logs.length) : 0;
    const avgTime = logs.length > 0 ? (logs.reduce((sum, l) => sum + l.timeToActionSeconds, 0) / logs.length) : 0;
    const escapeRate = logs.length > 0 ? (logs.filter(l => l.leftSystemForExternal).length / logs.length) : 0;

    // Workflow stickiness score (inverse of escape rate * avg time)
    const stickiness = logs.length > 0 ? (1 / ( (escapeRate * 10) + (avgTime / 60) + 1)) : 0;

    return {
      metrics: {
        avgClicks,
        avgTimeToActionSeconds: avgTime,
        externalToolEscapeRate: escapeRate,
        workflowStickinessScore: stickiness
      },
      improvements: improvements.filter(i => i.status === 'pending')
    };
  }
}
