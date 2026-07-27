import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { ProjectService } from '../project.service.js';
import { AnalysisService } from './analysis.service.js';
import { LlmService } from './llm.service.js';
import { TaskService } from '../task.service.js';
import { NotificationService } from '../notification.service.js';
import { Type } from '@google/genai';

export class TaskGeneratorService {
  static async generateTasks(projectId: string, orgId: string) {
    // 1. Fetch Project
    const project = ProjectService.getProject(projectId, orgId) as any;
    if (!project) throw new Error("Project not found");

    // 2. Fetch Project Analysis
    const analysis = AnalysisService.getAnalysis(projectId, orgId);
    let analysisText = "";
    if (analysis) {
       analysisText = `
       System Type: ${analysis.systemType}
       Roles Available: ${analysis.roles.join(', ')}
       `;
    }

    // Adapt to Intelligence Stage
    let intelligenceLevelStr = "Initial understanding - base repository metadata only.";
    if (project.intelligenceBuilt) {
       intelligenceLevelStr = "Full codebase graph intelligence and deep relationship mapping.";
    } else if (project.repoTreeBuilt) {
       intelligenceLevelStr = "File-level structure and architecture map.";
    } else if (project.commitsSynced) {
       intelligenceLevelStr = "Commit history and active contributor behaviors.";
    }

    // 3. Construct Prompt
    const prompt = `
      You are an elite technical project manager.
      Generate a structured list of exactly 10 to 30 tasks for the following software project.
      The tasks should follow a sequential, logical order reflecting real Agile development workflows.

      Project Name: ${project.name}
      Description: ${project.description || 'No description provided'}
      Current Intelligence Level: ${intelligenceLevelStr}
      ${analysisText}

      Adjust your confidence and task specificity based on the 'Current Intelligence Level'. 
      If it is an early stage, keep the tasks slightly more high-level. 
      If full graph intelligence is built, create deep, file-specific, and highly technical tasks.

      Requirements for tasks:
      - title: Short, actionable title (e.g., "Design Database Schema")
      - description: Further details on what the task accomplishes
      - role: Recommended role
      - estimatedHours: A realistic hour estimate (integer)
      - dependencies: Array of task titles that must be completed before this one can start (can be empty).

      Return the list as a JSON array of task objects.
    `;

    const schema = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          role: { type: Type.STRING },
          estimatedHours: { type: Type.INTEGER },
          dependencies: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING }, 
            description: "Titles of tasks this task depends on" 
          }
        },
        required: ["title", "description", "role", "estimatedHours", "dependencies"]
      }
    };

    // 4. Generate Structured Task List via LLM
    const generatedTasks = await LlmService.generateStructured<any[]>(prompt, schema);

    // 5. Save to DB using a transaction for reliability
    const insertStmt = db.prepare(`
      INSERT INTO tasks (id, projectId, orgId, title, description, role, estimatedHours, taskOrder, dependencies)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const saveMany = db.transaction((tasks: any[]) => {
      for (let i = 0; i < tasks.length; i++) {
        const t = tasks[i];
        insertStmt.run(
          uuidv4(), 
          projectId, 
          orgId, 
          t.title, 
          t.description, 
          t.role || 'Unassigned', 
          t.estimatedHours || 0, 
          i, // using array index as order
          JSON.stringify(t.dependencies || [])
        );
      }
    });

    saveMany(generatedTasks);

    // 6. Send Notifications
    try {
      await NotificationService.sendDailySummary(
        projectId, 
        orgId, 
        `Generated ${generatedTasks.length} tasks for the project. The roadmap is now available.`
      );
    } catch (e) {
      console.error("Failed to send generation notification", e);
    }
    
    // 7. Return freshly saved data
    return TaskService.getTasksByProject(projectId, orgId);
  }

  static saveManualTasks(projectId: string, orgId: string, tasks: any[]) {
    const insertStmt = db.prepare(`
      INSERT INTO tasks (id, projectId, orgId, title, description, role, estimatedHours, taskOrder, dependencies)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const saveMany = db.transaction((tasksToSave: any[]) => {
      for (let i = 0; i < tasksToSave.length; i++) {
        const t = tasksToSave[i];
        insertStmt.run(
          uuidv4(), 
          projectId, 
          orgId, 
          t.title, 
          t.description, 
          t.role || 'Unassigned', 
          t.estimatedHours || 0, 
          i, 
          JSON.stringify(t.dependencies || [])
        );
      }
    });

    saveMany(tasks);
  }
}
