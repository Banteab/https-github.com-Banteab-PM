import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class IntegrityService {
  static async startWorker() {
    console.log('[IntegrityService] Background Worker Started');
    
    // Run integrity checks every 10 minutes
    setInterval(() => {
      this.runChecks().catch(e => console.error('[IntegrityService] Check failure:', e));
    }, 10 * 60 * 1000);

    // Initial run
    setTimeout(() => this.runChecks(), 5000);
  }

  static async runChecks() {
    console.log('[IntegrityService] Running Tenant Consistency Audit...');
    const violations = [];

    // 1. Projects without valid Org
    const orphanedProjects = db.prepare(`
      SELECT p.id, p.name FROM projects p 
      LEFT JOIN organizations o ON p.orgId = o.id 
      WHERE o.id IS NULL
    `).all() as any[];
    
    for (const p of orphanedProjects) {
      violations.push({ type: 'ORPHANED_PROJECT', id: p.id, detail: `Project ${p.name} has no valid org` });
    }

    // 2. Tasks without valid Project or Org
    const orphanedTasks = db.prepare(`
      SELECT t.id, t.title FROM tasks t 
      LEFT JOIN projects p ON t.projectId = p.id 
      LEFT JOIN organizations o ON t.orgId = o.id 
      WHERE p.id IS NULL OR o.id IS NULL
    `).all() as any[];

    for (const t of orphanedTasks) {
      violations.push({ type: 'ORPHANED_TASK', id: t.id, detail: `Task ${t.title} is orphaned` });
    }

    // 3. Queue jobs for deleted orgs
    const badJobs = db.prepare(`
      SELECT q.id FROM job_queue q 
      JOIN organizations o ON q.orgId = o.id 
      WHERE o.status = 'DELETED' AND q.status != 'completed'
    `).all() as any[];

    if (badJobs.length > 0) {
      db.prepare(`
        UPDATE job_queue SET status = 'dead_letter', error = 'Organization Deleted' 
        WHERE id IN (${badJobs.map(() => '?').join(',')})
      `).run(...badJobs.map(j => j.id));
      
      violations.push({ type: 'QUEUE_CLEANUP', count: badJobs.length, detail: 'Moved jobs for deleted orgs to DLQ' });
    }

    // Log violations to system_logs or ai_audit_log (depending on implementation)
    if (violations.length > 0) {
      console.warn('[IntegrityService] Violations found:', violations.length);
      for (const v of violations) {
        db.prepare('INSERT INTO system_logs (id, orgId, eventType, status, payload) VALUES (?, ?, ?, ?, ?)')
          .run(uuidv4(), 'SYSTEM', 'INTEGRITY_VIOLATION', 'ERROR', JSON.stringify(v));
      }
    }
  }
}
