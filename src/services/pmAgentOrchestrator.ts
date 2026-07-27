import { RepoScannerModule } from './repoScannerModule';
import { GeminiService, prompts } from './geminiService';
import { fetchApi } from '../lib/api';
import { db } from '../lib/firebase';
import { writeBatch, doc, collection } from 'firebase/firestore';

export class TaskGeneratorModule {
  static async generateTasks(project: any, projectAnalysis: any, teamPlan: any) {
    const taskPrompt = prompts.generateTasks(project, projectAnalysis, teamPlan);
    const generatedTasks = await GeminiService.generateStructured<any[]>(taskPrompt.prompt, taskPrompt.schema as any);
    return generatedTasks;
  }
}

export class TeamPlannerModule {
  static async planTeam(project: any, analysis: any) {
    const teamPrompt = prompts.planTeam(project, analysis);
    const team = await GeminiService.generateStructured<any>(teamPrompt.prompt, teamPrompt.schema as any);
    return team;
  }
}

export class GitHubTrackerModule {
  static async syncIssues(projectId: string) {
    return fetchApi(`/github/sync-issues`, { 
      method: 'POST',
      body: JSON.stringify({ projectId })
    });
  }
}

/**
 * The PM Agent acts as an orchestrator, delegating tasks to its internal modules.
 */
export class PMAgentOrchestrator {
  public repoScanner = RepoScannerModule;
  public taskGenerator = TaskGeneratorModule;
  public teamPlanner = TeamPlannerModule;
  public githubTracker = GitHubTrackerModule;

  static async runFullSetup(project: any, orgId: string, currentTasks: any[] = []) {
     const agent = new PMAgentOrchestrator();
     
     // 1. Repo Scan
     let codebaseContextText = '';
     try {
       codebaseContextText = await agent.repoScanner.scan(project.id, orgId, project.repoUrl ? 'github' : 'local');
     } catch (e) {
       console.warn('Could not fetch codebase context', e);
     }

     // 2. Project Analysis
     const analysisPrompt = prompts.analyzeProject(project, codebaseContextText);
     const analysis = await GeminiService.generateStructured<any>(analysisPrompt.prompt, analysisPrompt.schema as any);

     // 3. Team Planning
     const teamPlan = await agent.teamPlanner.planTeam(project, analysis);

     // 4. Task Generation
     const tasks = await agent.taskGenerator.generateTasks(project, analysis, teamPlan);

     return { analysis, teamPlan, tasks };
  }
}
