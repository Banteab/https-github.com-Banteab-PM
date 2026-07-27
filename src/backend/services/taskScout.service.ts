import { LlmService } from './ai/llm.service.js';
import { db } from '../lib/firebase-admin.js';
import { Type } from "@google/genai";

// No top-level instantiation to avoid errors if API key is missing during module load

export interface ScopedTask {
  title: string;
  description: string;
  affectedFiles: string[];
  module: string;
  estimateRange: string;
  suggestedAssignee: string;
  confidenceScore: number;
}

export class TaskScoutService {
  /**
   * Transforms raw unstructured input into a grounded, ready-to-ship task.
   */
  static async scoutTask(projectId: string, rawInput: string): Promise<ScopedTask> {
    console.log(`[TaskScout] Processing input for project ${projectId}: "${rawInput}"`);

    // 1. Fetch Repo Intelligence
    const intelDoc = await db.collection('projects').doc(projectId).collection('intelligence').doc('latest').get();
    const intelligence = intelDoc.data();

    if (!intelligence) {
      throw new Error("Repository intelligence not found. Please scan the repo first.");
    }

    // 2. Build Context for AI
    const prompt = `
      You are a Senior Project Manager Agent. 
      Transform the following messy input into a structured engineering task.
      
      INPUT: "${rawInput}"
      
      REPOSITORY CONTEXT:
      File Tree Excerpt:
      ${intelligence.fileTree.split('\n').slice(0, 100).join('\n')}
      
      Modules:
      ${JSON.stringify(intelligence.modules.map((m: any) => m.name))}
      
      Ownership Hint:
      ${JSON.stringify(intelligence.ownership)}

      Provide a structured engineering task based on this context.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        affectedFiles: { type: Type.ARRAY, items: { type: Type.STRING } },
        module: { type: Type.STRING },
        estimateRange: { type: Type.STRING },
        suggestedAssignee: { type: Type.STRING },
        confidenceScore: { type: Type.NUMBER }
      },
      required: ["title", "description", "module", "estimateRange"]
    };

    return await LlmService.generateStructured<ScopedTask>(prompt, schema as any);
  }
}
