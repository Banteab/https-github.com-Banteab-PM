import { Request, Response } from 'express';
import { ValidationService } from '../services/validation.service.js';
import { db } from '../db.js';

export class ValidationController {
  static async runLoadTest(req: Request, res: Response) {
    const simulationId = await ValidationService.startSimulation('Multi-Tenant Load Test');
    // Run in background
    ValidationService.runLoadTest(simulationId, { orgCount: 3, commitsPerOrg: 20 })
      .catch(console.error);
    res.json({ success: true, simulationId });
  }

  static async runBillingTest(req: Request, res: Response) {
    const simulationId = await ValidationService.startSimulation('Billing Enforcement Test');
    const results = await ValidationService.validateBillingEnforcement(simulationId);
    res.json({ success: true, simulationId, results });
  }

  static async runAiBenchmark(req: Request, res: Response) {
    const simulationId = await ValidationService.startSimulation('AI Accuracy Benchmark');
    const results = await ValidationService.benchmarkAiAccuracy(simulationId);
    res.json({ success: true, simulationId, results });
  }

  static async runResilienceTest(req: Request, res: Response) {
    const simulationId = await ValidationService.startSimulation('System Resilience Test');
    const results = await ValidationService.testResilience(simulationId);
    res.json({ success: true, simulationId, results });
  }

  static async getResults(req: Request, res: Response) {
    const results = db.prepare(`
      SELECT * FROM simulation_results 
      ORDER BY createdAt DESC 
      LIMIT 20
    `).all();
    res.json(results);
  }

  static async getProductionScore(req: Request, res: Response) {
    const lastTests = db.prepare(`
      SELECT score FROM simulation_results 
      WHERE status = 'completed'
      ORDER BY createdAt DESC 
      LIMIT 5
    `).all() as { score: number }[];

    if (lastTests.length === 0) return res.json({ score: 0 });

    const totalScore = lastTests.reduce((acc, t) => acc + t.score, 0);
    const avgScore = totalScore / lastTests.length;

    res.json({ 
      score: avgScore,
      rating: avgScore > 90 ? 'Enterprise Ready' : avgScore > 70 ? 'Production Ready' : 'Development',
      testCount: lastTests.length
    });
  }
}
