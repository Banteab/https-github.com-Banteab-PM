import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import { LlmService } from './ai/llm.service.js';
import { Type } from '@google/genai';
import { DuplicateTaskDetector } from './ai/execution.detector.js';
import { OperationalPersonaService } from './ai/persona.service.js';

export class TaskService {
  static getTasksByProject(projectId: string, orgId: string) {
    const stmt = db.prepare('SELECT * FROM tasks WHERE projectId = ? AND orgId = ? ORDER BY taskOrder ASC');
    const tasks = stmt.all(projectId, orgId) as any[];
    
    return tasks.map(t => ({
      ...t,
      // Execution summary
      execution: db.prepare('SELECT type, externalId FROM task_execution_links WHERE taskId = ?').all(t.id),
      // AI Perspective
      perspective: db.prepare('SELECT thoughtProcess, confidence, uncertaintyPoints FROM ai_reasoning_logs WHERE entityId = ?').get(t.id),
      // Safely parse JSON array
      dependencies: (() => {
        if (typeof t.dependencies !== 'string' || !t.dependencies.trim()) return [];
        try {
          return JSON.parse(t.dependencies);
        } catch (e) {
          return [];
        }
      })()
    }));
  }

  static getTask(id: string, orgId: string) {
    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND orgId = ?').get(id, orgId) as any;
    if (!task) return null;
    
    return {
      ...task,
      execution: db.prepare('SELECT * FROM task_execution_links WHERE taskId = ?').all(id),
      perspective: db.prepare('SELECT * FROM ai_reasoning_logs WHERE entityId = ?').get(id)
    };
  }

  static async createDraftTask(input: string, projectId: string, orgId: string) {
    // 1. Duplicate Check
    const dupCheck = DuplicateTaskDetector.detect(projectId, orgId, input, '');
    if (dupCheck.isPossibleDuplicate) {
       // Log but proceed or throw? For now we'll tag it.
       console.warn(`Potential duplicate task detected for input: ${input}`);
    }

    const prompt = `
      Convert the following user input into a single, structured software development task.
      User Input: "${input}"
      
      Determine the task's scope, affected files, required role, and provide confidence scores for scope, files, and assignment (each 0.0 to 1.0).
      
      CRITICAL: Use the attached Semantic Code Graph to identify the actual files and modules affected.
      Be precise. Only select files that exist in the listed graph context.
      
      Graph Context:
      ${JSON.stringify({ 
         projectFiles: db.prepare('SELECT path FROM code_nodes WHERE projectId = ? AND type = "file"').all(projectId).map((r: any) => r.path),
         modules: db.prepare('SELECT path as moduleName FROM code_nodes WHERE projectId = ? AND type = "module"').all(projectId).map((r: any) => r.moduleName)
      })}
    `;

    const schema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        role: { type: Type.STRING },
        estimatedHours: { type: Type.INTEGER },
        confidence: {
          type: Type.OBJECT,
          properties: {
            scope: { type: Type.NUMBER },
            files: { type: Type.NUMBER },
            assignment: { type: Type.NUMBER }
          }
        },
        files: { type: Type.ARRAY, items: { type: Type.STRING } },
        uncertaintyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
        reasoning: { type: Type.STRING }
      },
      required: ["title", "description", "role", "estimatedHours", "confidence", "reasoning"]
    };

    const generated = await LlmService.generateStructured<any>(prompt, schema);
    
    const taskId = uuidv4();
    let overallConfidence = (generated.confidence?.scope + generated.confidence?.files + generated.confidence?.assignment) / 3 || 1.0;
    
    // Apply dynamic AI Calibration
    let modifier = 1.0;
    try {
       const { TaskCalibrationService } = await import('./calibration.service.js');
       modifier = TaskCalibrationService.getProjectConfidenceModifier(projectId, orgId);
    } catch (e: any) {
       console.error("Failed to load calibration service", e);
    }
    overallConfidence = Math.max(0.0, Math.min(overallConfidence * modifier, 1.0));
    
    // AI Confidence calibration layer
    let initialStatus = 'draft';
    let finalDecision = 'accepted';
    
    if (overallConfidence < 0.6) {
      initialStatus = 'needs_clarification';
      finalDecision = 'needs_clarification';
    }

    db.transaction(() => {
      db.prepare(`
        INSERT INTO tasks (id, projectId, orgId, title, description, role, estimatedHours, status, confidenceScore, confidence, affectedFiles)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        taskId,
        projectId,
        orgId,
        generated.title,
        generated.description,
        generated.role || 'Unassigned',
        generated.estimatedHours || 0,
        initialStatus,
        overallConfidence,
        JSON.stringify(generated.confidence),
        JSON.stringify(generated.files || [])
      );

      // New Operational Reasoning Log
      db.prepare(`
        INSERT INTO ai_reasoning_logs (id, orgId, entityId, entityType, thoughtProcess, confidence, uncertaintyPoints)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(),
        orgId,
        taskId,
        'task',
        OperationalPersonaService.refine(generated.reasoning),
        overallConfidence,
        JSON.stringify(generated.uncertaintyPoints || [])
      );

      // Legacy Observability (Optional maintenance)
      db.prepare(`
        INSERT INTO ai_decision_logs (id, projectId, orgId, taskId, prompt, output, confidenceScore, finalDecision)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(),
        projectId,
        orgId,
        taskId,
        prompt,
        JSON.stringify(generated),
        overallConfidence,
        finalDecision
      );
    })();

    return { taskId, ...generated, confidenceScore: overallConfidence, status: initialStatus };
  }

  static linkExecution(taskId: string, orgId: string, type: 'commit'|'pr'|'deployment'|'incident', externalId: string, metadata: any = {}) {
    db.prepare(`
      INSERT INTO task_execution_links (id, orgId, taskId, type, externalId, metadata)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), orgId, taskId, type, externalId, JSON.stringify(metadata));
  }

  // Finite State Machine Definition
  static readonly ALLOWED_TRANSITIONS: Record<string, string[]> = {
    'needs_clarification': ['draft', 'rejected'],
    'draft': ['pending_approval', 'approved', 'rejected', 'queued_external'],
    'pending_approval': ['approved', 'rejected'],
    'approved': ['queued_external', 'in_progress'],
    'queued_external': ['in_progress', 'failed_external_action'],
    'failed_external_action': ['queued_external', 'approved', 'rejected'],
    'in_progress': ['completed', 'rejected'],
    'completed': [],
    'rejected': ['draft', 'pending_approval']
  };

  static updateTaskStatus(id: string, orgId: string, newStatus: string, actor: string = 'system', outboxEvents: { type: string, payload: any }[] = []) {
    const task = this.getTask(id, orgId);
    if (!task) throw new Error("Task not found");


    const currentStatus = task.status;
    const allowed = this.ALLOWED_TRANSITIONS[currentStatus] || [];
    
    // For backwards compatibility we still allow some loose transitions, 
    // but we strictly validate the new FSM states if it's one of them.
    if (this.ALLOWED_TRANSITIONS[currentStatus] && !allowed.includes(newStatus)) {
      // In a strict production system, we'd throw here.
      // But we will log a warning if it's a legacy transition like 'todo'
      if (!['todo', 'in_review', 'done'].includes(newStatus)) {
        throw new Error(`Invalid state transition from ${currentStatus} to ${newStatus}`);
      }
    }

    const tx = db.transaction((eventsToEnqueue: { type: string, payload: any }[] = []) => {
      db.prepare('UPDATE tasks SET status = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ? AND orgId = ?').run(newStatus, id, orgId);
      db.prepare(`
        INSERT INTO task_lifecycle_logs (id, orgId, taskId, oldState, newState, actor)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(uuidv4(), orgId, id, currentStatus, newStatus, actor);

      // Handle outbox events inside the transaction
      for (const evt of eventsToEnqueue) {
        db.prepare(`
          INSERT INTO outbox_events (id, orgId, aggregateId, aggregateType, eventType, payload, status)
          VALUES (?, ?, ?, ?, ?, ?, 'pending')
        `).run(uuidv4(), orgId, id, 'task', evt.type, JSON.stringify(evt.payload));
      }
    });

    tx(outboxEvents);
    if (outboxEvents.length > 0) {
      import('./events.service.js').then(module => {
        module.systemEvents.emit('outbox_ready');
      }).catch(console.error);
    }
    
    // Trigger accuracy logging if terminal
    if (['completed', 'done', 'rejected'].includes(newStatus)) {
        import('./calibration.service.js').then(mod => {
           let actualFiles: string[] = []; // Mock fetching actual files from commits...
           const feedbackStatus = newStatus === 'rejected' ? 'rejected' : 'approved';
           mod.TaskCalibrationService.logAccuracyData(id, orgId, actualFiles, actor, feedbackStatus);
        }).catch(console.error);
    }

    return this.getTask(id, orgId);
  }

  static bulkSyncTasks(projectId: string, orgId: string, tasks: any[]) {
    const stmt = db.prepare(`
      INSERT INTO tasks (id, projectId, orgId, title, description, status, role, estimatedHours, taskOrder)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        description = excluded.description,
        status = excluded.status,
        role = excluded.role,
        estimatedHours = excluded.estimatedHours,
        updatedAt = CURRENT_TIMESTAMP
    `);

    const transaction = db.transaction((ts) => {
      for (let i = 0; i < ts.length; i++) {
        const t = ts[i];
        // Generate UUID if not provided (for new tasks)
        const id = t.id || `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        stmt.run(
          id,
          projectId,
          orgId,
          t.title,
          t.description || '',
          t.status || 'todo',
          t.role || 'Unassigned',
          t.estimatedHours || 0,
          t.taskOrder ?? i
        );
      }
    });

    transaction(tasks);
  }
}
