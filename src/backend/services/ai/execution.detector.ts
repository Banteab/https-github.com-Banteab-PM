import { db } from '../../db.js';

export class DuplicateTaskDetector {
  /**
   * Checks if a proposed task title/description is a duplicate of something existing
   */
  static detect(projectId: string, orgId: string, title: string, description: string) {
    // Basic fuzzy match simulation
    const existing = db.prepare(`
      SELECT id, title FROM tasks 
      WHERE projectId = ? AND orgId = ? AND status NOT IN ('completed', 'rejected')
    `).all(projectId, orgId) as { id: string, title: string }[];

    const queryLower = title.toLowerCase();
    
    const possibleDuplicates = existing.filter(task => {
        const titleLower = task.title.toLowerCase();
        // Simple heuristic: if 70% of words overlap or title is substring
        if (titleLower.includes(queryLower) || queryLower.includes(titleLower)) return true;
        
        const words = queryLower.split(/\s+/);
        const matchCount = words.filter(w => w.length > 3 && titleLower.includes(w)).length;
        return matchCount > (words.length * 0.6);
    });

    if (possibleDuplicates.length > 0) {
      return {
        isPossibleDuplicate: true,
        matches: possibleDuplicates.map(m => m.id)
      };
    }

    return { isPossibleDuplicate: false };
  }
}

export class StaleExecutionDetector {
  /**
   * Finds tasks that haven't moved in days
   */
  static findStaleTasks(orgId: string) {
    const STALE_DAYS = 3;
    const staleTasks = db.prepare(`
      SELECT id, title, updatedAt FROM tasks 
      WHERE orgId = ? AND status NOT IN ('completed', 'rejected', 'archived')
      AND updatedAt < datetime('now', '-${STALE_DAYS} days')
    `).all(orgId) as any[];

    return staleTasks.map(t => ({
        taskId: t.id,
        title: t.title,
        staleSince: t.updatedAt,
        risk: 'ABANDONMENT'
    }));
  }

  /**
   * Detects PRs with no review activity (stub for external sync)
   */
  static findStalePRs(projectId: string, orgId: string) {
     // In a real app, we'd query local cache of GitHub PRs
     return [];
  }
}
