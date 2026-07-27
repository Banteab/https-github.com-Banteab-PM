import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import { QueueService } from './queue.service.js';
import { UsageService, MetricType } from './usage.service.js';
import { TaskUpdateService } from './taskUpdate.service.js';
import { AuditService, LogEventType, LogStatus } from './audit.service.js';

export class ValidationService {
  static async startSimulation(testName: string) {
    const simulationId = uuidv4();
    db.prepare(`
      INSERT INTO simulation_results (id, testName, scenario, report, startTime, status)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, 'running')
    `).run(simulationId, testName, 'VALIDATION', '{}');
    return simulationId;
  }

  static async completeSimulation(simulationId: string, status: string, metrics: any, score: number) {
    db.prepare(`
      UPDATE simulation_results 
      SET endTime = CURRENT_TIMESTAMP, status = ?, metrics = ?, score = ?
      WHERE id = ?
    `).run(status, JSON.stringify(metrics), score, simulationId);
  }

  /**
   * 🧪 Module 1 & 2: Multi-tenant High Load Simulation
   */
  static async runLoadTest(simulationId: string, options: { orgCount: number, commitsPerOrg: number }) {
    const metrics = {
      enqueued: 0,
      completed: 0,
      errors: 0,
      start: Date.now()
    };

    const orgs = db.prepare('SELECT id, plan FROM organizations LIMIT ?').all(options.orgCount) as any[];
    
    if (orgs.length === 0) {
      await this.completeSimulation(simulationId, 'failed', { error: 'No organizations found to simulate' }, 0);
      return { error: 'No organizations found' };
    }

    const tasks: Promise<any>[] = [];

    for (const org of orgs) {
      let project = db.prepare('SELECT id FROM projects WHERE orgId = ? LIMIT 1').get(org.id) as any;
      if (!project) {
        // Create a dummy project for testing if none exists
        const mockProjectId = `mock-proj-${org.id.slice(0, 8)}`;
        db.prepare('INSERT INTO projects (id, orgId, name) VALUES (?, ?, ?)').run(mockProjectId, org.id, 'Validation Test Project');
        project = { id: mockProjectId };
      }

      for (let i = 0; i < options.commitsPerOrg; i++) {
        tasks.push(QueueService.enqueue('PROCESS_GITHUB_COMMIT', {
          projectId: project.id,
          orgId: org.id,
          sha: `sim-${simulationId.slice(0, 8)}-${org.id.slice(0, 4)}-${i}`,
          message: `Simulated fix for task ${i}`,
          author: 'load-tester'
        }, { orgId: org.id, projectId: project.id }));
        metrics.enqueued++;
      }
    }

    await Promise.all(tasks);
    
    // Check isolation (Cross-tenant data leakage)
    const leakageCheck = db.prepare(`
      SELECT count(*) as leakage
      FROM system_logs l1
      JOIN system_logs l2 ON l1.projectId = l2.projectId
      WHERE l1.orgId != l2.orgId
    `).get() as any;

    const end = Date.now();
    const duration = (end - metrics.start) / 1000;
    const throughput = metrics.enqueued / duration;

    const score = leakageCheck.leakage > 0 ? 0 : Math.min(100, (throughput / 10) * 100);

    await this.completeSimulation(simulationId, 'completed', {
      ...metrics,
      duration,
      throughput,
      isolationPass: leakageCheck.leakage === 0
    }, score);

    return { simulationId, throughput, score };
  }

  /**
   * 🧪 Module 3: Billing Enforcement Validation
   */
  static async validateBillingEnforcement(simulationId: string) {
    // Create a temporary org with a limit
    const orgId = `temp-bill-org-${uuidv4().slice(0, 8)}`;
    db.prepare('INSERT INTO organizations (id, name, plan) VALUES (?, ?, ?)')
      .run(orgId, 'Billing Test Org', 'free');
    
    const projectId = uuidv4();
    db.prepare('INSERT INTO projects (id, orgId, name) VALUES (?, ?, ?)')
      .run(projectId, orgId, 'Billing Project');

    // Artificially max out usage
    db.prepare(`
      INSERT INTO org_usage_metrics (id, orgId, metricName, value, period)
      VALUES (?, ?, ?, ?, ?)
    `).run(uuidv4(), orgId, MetricType.AI_CALLS, 100, new Date().toISOString().substring(0, 7));

    let enforcementSuccess = false;
    try {
      await UsageService.checkLimit(orgId, MetricType.AI_CALLS);
    } catch (e: any) {
      if (e.message.includes('limit exceeded')) {
        enforcementSuccess = true;
      }
    }

    const score = enforcementSuccess ? 100 : 0;
    await this.completeSimulation(simulationId, 'completed', { enforcementSuccess }, score);
    
    // Cleanup
    db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
    db.prepare('DELETE FROM organizations WHERE id = ?').run(orgId);

    return { enforcementSuccess, score };
  }

  /**
   * 🧪 Module 4: AI Accuracy Benchmarking
   */
  static async benchmarkAiAccuracy(simulationId: string) {
    const matches = db.prepare(`
      SELECT matchResult, confidence, createdAt 
      FROM ai_audit_log 
      ORDER BY createdAt DESC 
      LIMIT 100
    `).all() as any[];

    if (matches.length === 0) {
      return { score: 0, message: "No AI matches to benchmark" };
    }

    let totalConfidence = 0;
    let highConfidenceMatches = 0;

    matches.forEach(m => {
      totalConfidence += m.confidence;
      if (m.confidence > 0.8) highConfidenceMatches++;
    });

    const avgConfidence = totalConfidence / matches.length;
    const accuracyEst = (highConfidenceMatches / matches.length) * 100;

    db.prepare(`
      INSERT INTO benchmark_results (id, simulationId, orgId, metricName, value)
      VALUES (?, ?, ?, ?, ?)
    `).run(uuidv4(), simulationId, 'SYSTEM', 'ai_avg_confidence', avgConfidence);

    await this.completeSimulation(simulationId, 'completed', { avgConfidence, accuracyEst }, accuracyEst);
    return { avgConfidence, accuracyEst };
  }

  /**
   * 🧪 Module 6: Failure Injection (Simulated AI Timeout)
   */
  static async testResilience(simulationId: string) {
    const results = {
      retryTriggered: false,
      recoverySuccess: false
    };

    // Simulate a failure in the queue
    const jobId = uuidv4();
    db.prepare(`
      INSERT INTO job_queue (id, type, payload, attempts, maxAttempts, status, error, scheduledAt)
      VALUES (?, 'PROCESS_GITHUB_COMMIT', '{}', 1, 3, 'failed', 'Simulated AI Timeout', CURRENT_TIMESTAMP)
    `).run(jobId);

    // Replay it
    await QueueService.replayJob(jobId);
    
    const updatedJob = db.prepare('SELECT status FROM job_queue WHERE id = ?').get(jobId) as any;
    if (updatedJob.status === 'pending') {
      results.retryTriggered = true;
      results.recoverySuccess = true;
    }

    const score = results.recoverySuccess ? 100 : 0;
    await this.completeSimulation(simulationId, 'completed', results, score);
    return results;
  }
}
