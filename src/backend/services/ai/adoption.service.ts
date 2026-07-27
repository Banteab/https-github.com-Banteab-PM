import { db } from '../../db.js';

export class AdoptionService {
  /**
   * Generates a report on how much the team is actually adopting AI suggestions.
   */
  static getAdoptionReport(projectId: string, orgId: string) {
    const actions = db.prepare('SELECT * FROM action_log WHERE projectId = ? AND orgId = ?').all(projectId, orgId) as any[];
    
    const total = actions.length;
    const accepted = actions.filter(a => a.status === 'accepted').length;
    const executed = actions.filter(a => a.status === 'executed').length;
    const rejected = actions.filter(a => a.status === 'rejected').length;
    const suggested = actions.filter(a => a.status === 'suggested').length;

    const adoptionRate = total > 0 ? ((accepted + executed) / (total - suggested || 1)) : 0;
    const overrideRate = total > 0 ? (rejected / (total - suggested || 1)) : 0;

    // Workflow Shift Score: How much is executed autonomously vs manually
    const taskActivities = db.prepare('SELECT count(*) as count FROM task_activity WHERE projectId = ? AND orgId = ?').get(projectId, orgId) as any;
    const actionsExecuted = executed;
    
    const workflowShiftScore = taskActivities.count > 0 ? (actionsExecuted / taskActivities.count) : 0;

    const adaptationHistory = db.prepare('SELECT * FROM adaptation_log WHERE projectId = ? AND orgId = ? ORDER BY createdAt DESC').all(projectId, orgId);

    return {
      projectId,
      metrics: {
        totalActions: total,
        adoptionRate,
        overrideRate,
        workflowShiftScore,
        statusBreakdown: {
          suggested,
          accepted,
          executed,
          rejected
        }
      },
      rejectionInsights: actions
        .filter(a => a.status === 'rejected' && a.rejectionReason)
        .map(a => ({
          actionTitle: a.title,
          reason: a.rejectionReason,
          humanAction: a.humanActionTaken
        })),
      adaptationHistory,
      recommendation: adoptionRate > 0.7 ? "Scale: Team trusts the AI PM system." : 
                     adoptionRate > 0.4 ? "Iterate: Team is cautious, requires better justifications." : 
                     "Pivot: System is being ignored or bypassed."
    };
  }

  static async logOverride(actionId: string, orgId: string, reason: string, humanAction: string) {
    db.prepare(`
      UPDATE action_log 
      SET rejectionReason = ?, humanActionTaken = ?, status = 'rejected'
      WHERE id = ? AND orgId = ?
    `).run(reason, humanAction, actionId, orgId);
  }
}
