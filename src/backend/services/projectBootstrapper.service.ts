import { LlmService } from './ai/llm.service.js';
import { GithubService } from '../integrations/github.service.js';
import { Type } from "@google/genai";

// No top-level instantiation to avoid errors if API key is missing during module load

export interface ProjectArchitecture {
  folderStructure: string[];
  coreFiles: string[];
  suggestedStack: string;
  initialTasks: { title: string; description: string; module: string }[];
}

export class ProjectBootstrapperService {
  /**
   * Bootstraps a new project from a high-level idea.
   */
  static async bootstrapFromIdea(orgId: string, projectName: string, description: string): Promise<ProjectArchitecture> {
    console.log(`[Bootstrapper] Designing project "${projectName}": ${description}`);

    const prompt = `
      You are a Lead Solutions Architect.
      Design a modern software architecture for the following project idea.
      
      PROJECT: "${projectName}"
      DESCRIPTION: "${description}"
      
      Provide a folder structure, core files, suggested tech stack, and initial tasks.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        folderStructure: { type: Type.ARRAY, items: { type: Type.STRING } },
        coreFiles: { type: Type.ARRAY, items: { type: Type.STRING } },
        suggestedStack: { type: Type.STRING },
        initialTasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              module: { type: Type.STRING }
            },
            required: ["title", "description", "module"]
          }
        }
      },
      required: ["folderStructure", "coreFiles", "suggestedStack", "initialTasks"]
    };

    return await LlmService.generateStructured<ProjectArchitecture>(prompt, schema as any);
  }

  /**
   * Creates the real GitHub repository and initializes structure.
   */
  static async createRepository(orgId: string, projectName: string, architecture: ProjectArchitecture) {
    // In a real system, this would call GithubService.createRepo()
    // For now we simulate the repo creation logic
    const repoName = projectName.toLowerCase().replace(/\s+/g, '-');
    const repoUrl = `https://github.com/${orgId}/${repoName}`;
    
    console.log(`[Bootstrapper] Initializing Repository: ${repoUrl}`);
    
    // Simulate initial commit with folder structure
    // await GithubService.initializeRepo(repoUrl, architecture.folderStructure);
    
    return {
      repoUrl,
      repoName
    };
  }
}
