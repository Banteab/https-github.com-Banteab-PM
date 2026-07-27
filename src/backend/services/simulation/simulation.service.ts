import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { ProjectService } from '../project.service.js';
import { TaskGeneratorService } from '../ai/taskGenerator.service.js';
import { GithubService } from '../../integrations/github.service.js';
import { TaskMatchingEngine } from '../ai/matching.service.js';
import { TaskUpdateService } from '../taskUpdate.service.js';
import { InsightService } from '../ai/insight.service.js';
import { ActionService } from '../ai/action.service.js';
import { LlmService } from '../ai/llm.service.js';
import { Type } from '@google/genai';

interface SimulationReport {
  totalCommits: number;
  correctTaskMatches: number;
  incorrectMatches: number;
  missedDelays: number;
  falseActions: number;
  riskDetectionAccuracy: number;
  actionQualityScore: number;
  failureAnalysis: string;
  reliabilityScore: number;
  suggestions: string[];
}

export class SimulationService {
  static readonly SYSTEM_ORG = 'SYSTEM_INTERNAL';
  
  static async runSimulation(scenarioName: string) {
    console.log(`Starting Simulation: ${scenarioName}`);
    
    // 1. Setup Environment
    const orgStmt = db.prepare('INSERT OR IGNORE INTO organizations (id, name, ownerId) VALUES (?, ?, ?)');
    orgStmt.run(this.SYSTEM_ORG, 'Internal Simulation Org', 'system-admin');
    
    const projectId = uuidv4();
    ProjectService.createProject(
      this.SYSTEM_ORG,
      `Simulation_${scenarioName}_${Date.now()}`,
      "Autonomous software development simulation project.",
      "https://github.com/simulation/test-repo",
      null
    );
    
    // We need the ID back, but ProjectService.create might not return it directly or use our passed ID.
    // Let's find the latest project for this org.
    const latestProject = db.prepare('SELECT id FROM projects WHERE orgId = ? ORDER BY createdAt DESC LIMIT 1').get(this.SYSTEM_ORG) as any;
    const pid = latestProject.id;

    // 2. Generate Tasks
    const systemType = "Web Application";
    const complexity = "MEDIUM";
    const estimatedDays = 14;
    const roles = ["Frontend Engineer", "Backend Engineer", "DevOps"];
    
    // Save analysis first
    const analysisId = uuidv4();
    db.prepare('INSERT INTO project_analysis (id, projectId, orgId, summary, systemType, complexity, estimatedDays, roles) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(analysisId, pid, this.SYSTEM_ORG, "Simulated e-commerce storefront project.", systemType, complexity, estimatedDays, JSON.stringify(roles));

    await TaskGeneratorService.generateTasks(pid, this.SYSTEM_ORG);
    const tasks = db.prepare('SELECT * FROM tasks WHERE projectId = ? AND orgId = ?').all(pid, this.SYSTEM_ORG) as any[];

    // 3. Scenario Execution
    const report = await this.executeScenario(scenarioName, pid, tasks);

    // 4. Persistence
    db.prepare('INSERT INTO simulation_results (id, testName, scenario, report, accuracy, startTime, endTime, status, score) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(uuidv4(), `Simulation_${scenarioName}`, scenarioName, JSON.stringify(report), report.reliabilityScore, new Date().toISOString(), new Date().toISOString(), 'completed', report.reliabilityScore);

    return report;
  }

  private static async executeScenario(scenario: string, projectId: string, tasks: any[]): Promise<SimulationReport> {
    const stats = {
      commits: 0,
      matches: 0,
      failures: 0
    };

    console.log(`Executing Scenario ${scenario}...`);

    if (scenario === 'A') {
      // Scenario A: 48h delay
      await this.sendCommits(projectId, tasks.slice(0, 2), 2);
      const oldTime = new Date(Date.now() - (50 * 60 * 60 * 1000)).toISOString();
      db.prepare('UPDATE task_activity SET createdAt = ? WHERE projectId = ? AND orgId = ?').run(oldTime, projectId, this.SYSTEM_ORG);
      db.prepare('UPDATE commit_log SET timestamp = ? WHERE projectId = ? AND orgId = ?').run(oldTime, projectId, this.SYSTEM_ORG);
    } else if (scenario === 'B') {
      // Scenario B: Multi-task commit
      await this.simulateDeveloper(projectId, 'senior_dev', `Updated ${tasks[0].title} and ${tasks[1].title} with shared logic`, tasks.slice(0, 2));
    } else if (scenario === 'C') {
      // Scenario C: Vague message
      await this.simulateDeveloper(projectId, 'junior_dev', "fixed some stuff in the code", []);
    } else if (scenario === 'D') {
      // Scenario D: Blocked dependency
      const taskA = tasks[0];
      const taskB = tasks[1];
      db.prepare('UPDATE tasks SET dependencies = ? WHERE id = ? AND orgId = ?').run(JSON.stringify([taskA.title]), taskB.id, this.SYSTEM_ORG);
      db.prepare("UPDATE tasks SET status = 'pending' WHERE id = ? AND orgId = ?").run(taskB.id, this.SYSTEM_ORG);
      db.prepare("UPDATE tasks SET status = 'done' WHERE id = ? AND orgId = ?").run(taskA.id, this.SYSTEM_ORG);
    }

    // Interval Simulation (Processing loop)
    const unprocessed = GithubService.getUnprocessedCommits(projectId, this.SYSTEM_ORG) as any[];
    for (const c of unprocessed) {
        stats.commits++;
        try {
          const match = await TaskMatchingEngine.processCommit(projectId, this.SYSTEM_ORG, {
            sha: c.commitSha,
            message: c.message,
            author: c.author
          });
          
          if (match) {
            const updateResult = await TaskUpdateService.applyCommitMatch(this.SYSTEM_ORG, projectId, c.commitSha, match);
            if (updateResult.updated) stats.matches++;
            else stats.failures++;
          } else {
            stats.failures++;
          }
        } catch (e) {
          console.error("Progress matching failed:", e);
          stats.failures++;
        }
        GithubService.markCommitProcessed(c.id, this.SYSTEM_ORG);
    }

    // Trigger AI PM pipelines
    const insight = await InsightService.generateProjectInsights(projectId, this.SYSTEM_ORG);
    const actions = await ActionService.generateActions(projectId, this.SYSTEM_ORG);

    return await this.evaluateSimulation(scenario, stats, insight, actions);
  }

  private static async sendCommits(projectId: string, targetTasks: any[], count: number) {
    for (let i = 0; i < count; i++) {
        const t = targetTasks[i % targetTasks.length];
        const msg = `Implementing ${t.title} - iteration ${i}`;
        GithubService.simulatedCommit(projectId, this.SYSTEM_ORG, msg, "sim_dev", new Date().toISOString());
    }
  }

  private static async simulateDeveloper(projectId: string, type: string, message: string, _tasks: any[]) {
      const author = `sim_${type}`;
      GithubService.simulatedCommit(projectId, this.SYSTEM_ORG, message, author, new Date().toISOString());
  }

  private static async evaluateSimulation(scenario: string, stats: any, insight: any, actions: any[]): Promise<SimulationReport> {
    const prompt = `
      You are an AI System Auditor.
      Evaluate the following simulation run of an AI Project Management system.
      
      Scenario: ${scenario}
      Stats: ${JSON.stringify(stats)}
      AI Insight Summary: ${insight.summary}
      AI Insight Risk: ${insight.riskLevel}
      Calculated Progress: ${insight.progressPercentage}%
      AI Actions Suggested: ${JSON.stringify(actions.map(a => a.title))}
      
      Provide a structured report with:
      - total_commits
      - correct_task_matches
      - incorrect_matches
      - missed_delays
      - false_actions
      - risk_detection_accuracy (0-1)
      - action_quality_score (0-1)
      - failure_analysis
      - reliability_score (0-1)
      - suggestions
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        total_commits: { type: Type.NUMBER },
        correct_task_matches: { type: Type.NUMBER },
        incorrect_matches: { type: Type.NUMBER },
        missed_delays: { type: Type.NUMBER },
        false_actions: { type: Type.NUMBER },
        risk_detection_accuracy: { type: Type.NUMBER },
        action_quality_score: { type: Type.NUMBER },
        failure_analysis: { type: Type.STRING },
        reliability_score: { type: Type.NUMBER },
        suggestions: { type: Type.ARRAY, items: { type: Type.STRING } }
      },
      required: ["total_commits", "reliability_score"]
    };

    const evaluation = await LlmService.generateStructured<any>(prompt, schema);
    
    return {
        totalCommits: evaluation.total_commits,
        correctTaskMatches: evaluation.correct_task_matches,
        incorrectMatches: evaluation.incorrect_matches,
        missedDelays: evaluation.missed_delays,
        falseActions: evaluation.false_actions,
        riskDetectionAccuracy: evaluation.risk_detection_accuracy,
        actionQualityScore: evaluation.action_quality_score,
        failureAnalysis: evaluation.failure_analysis,
        reliabilityScore: evaluation.reliability_score,
        suggestions: evaluation.suggestions
    };
  }
}
