import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { TaskMatchingEngine } from '../ai/matching.service.js';
import { LlmService } from '../ai/llm.service.js';
import { Type } from '@google/genai';

export class SandboxService {
  static async createSandbox(projectId: string, orgId: string, name: string) {
    const sandboxId = uuidv4();
    
    db.prepare('INSERT INTO sandboxes (id, projectId, orgId, name) VALUES (?, ?, ?, ?)')
      .run(sandboxId, projectId, orgId, name);

    // Copy current tasks to sandbox
    const tasks = db.prepare('SELECT title, description, status FROM tasks WHERE projectId = ? AND orgId = ?')
      .all(projectId, orgId) as any[];

    const insertTask = db.prepare('INSERT INTO sandbox_tasks (id, sandboxId, title, description, status) VALUES (?, ?, ?, ?, ?)');
    
    for (const task of tasks) {
      insertTask.run(uuidv4(), sandboxId, task.title, task.description, task.status);
    }

    return sandboxId;
  }

  static async simulateChange(sandboxId: string, changeMessage: string) {
    const sandbox = db.prepare('SELECT * FROM sandboxes WHERE id = ?').get(sandboxId) as any;
    if (!sandbox) throw new Error("Sandbox not found");

    const tasks = db.prepare('SELECT title, description, status FROM sandbox_tasks WHERE sandboxId = ?').all(sandboxId) as any[];

    const prompt = `
      You are an AI Simulator.
      Given a project's current task state and a proposed change (commit message or feature idea), predict how the tasks would evolve.
      
      Tasks: ${JSON.stringify(tasks)}
      Proposed Change: ${changeMessage}
      
      Predict:
      1. Which tasks would be updated or completed.
      2. If any new tasks would be created.
      3. What the overall impact on project progress would be.
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        updatedTasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              newStatus: { type: Type.STRING },
              reason: { type: Type.STRING }
            }
          }
        },
        newTasks: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING }
            }
          }
        },
        impactSummary: { type: Type.STRING },
        progressDelta: { type: Type.NUMBER }
      }
    };

    return await LlmService.generateStructured<any>(prompt, schema);
  }
}
