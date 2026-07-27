import { db } from '../db.js';

export class VelocityService {
  static getVelocity(projectId: string, orgId: string) {
    // Velocity calculation: tasks completed in the last 7 days
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    
    const completedTasks = db.prepare(`
      SELECT COUNT(*) as count 
      FROM tasks 
      WHERE projectId = ? AND orgId = ? AND status = 'completed' AND updatedAt > ?
    `).get(projectId, orgId, sevenDaysAgo) as any;

    const totalTasks = db.prepare(`
      SELECT COUNT(*) as count 
      FROM tasks 
      WHERE projectId = ? AND orgId = ?
    `).get(projectId, orgId) as any;

    const activeTasks = db.prepare(`
      SELECT COUNT(*) as count 
      FROM tasks 
      WHERE projectId = ? AND orgId = ? AND status = 'active'
    `).get(projectId, orgId) as any;

    const pendingTasks = db.prepare(`
      SELECT COUNT(*) as count 
      FROM tasks 
      WHERE projectId = ? AND orgId = ? AND status = 'pending'
    `).get(projectId, orgId) as any;

    return {
      weeklyVelocity: completedTasks.count,
      totalTasks: totalTasks.count,
      activeTasks: activeTasks.count,
      pendingTasks: pendingTasks.count,
      roadmapBreakdown: {
        completed: completedTasks.count,
        active: activeTasks.count,
        pending: pendingTasks.count
      }
    };
  }
}
