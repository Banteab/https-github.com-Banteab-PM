import { db } from '../db.js';
import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { TaskService } from '../services/task.service.js';

export class TaskController {
  static getTasks(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = req.query.projectId as string;
      const orgId = req.tenant.orgId;
      
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const tasks = TaskService.getTasksByProject(projectId, orgId);
      return res.status(200).json(tasks);
    } catch(e: any) {
      console.error('Error fetching tasks:', e);
      return res.status(500).json({ error: e.message || 'Internal Error' });
    }
  }

  static getTasksByProjectId(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const orgId = req.tenant.orgId;
      
      if (!projectId) return res.status(400).json({ error: 'projectId is required' });

      const tasks = TaskService.getTasksByProject(projectId, orgId);
      return res.status(200).json(tasks);
    } catch(e: any) {
      console.error('Error fetching tasks by project:', e);
      return res.status(500).json({ error: e.message || 'Internal Error' });
    }
  }

  static getTask(req: AuthenticatedRequest, res: Response) {
    const { id } = req.params;
    const orgId = req.tenant.orgId;
    const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND orgId = ?').get(id, orgId);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    return res.json(task);
  }

  static getTaskHistory(req: AuthenticatedRequest, res: Response) {
    const { id } = req.params;
    const orgId = req.tenant.orgId;
    const history = db.prepare('SELECT * FROM task_history WHERE taskId = ? AND orgId = ? ORDER BY createdAt DESC').all(id, orgId);
    return res.json(history);
  }

  static async bulkSync(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId, tasks } = req.body;
      const orgId = req.tenant.orgId;

      if (!projectId) return res.status(400).json({ error: 'projectId is required' });
      if (!Array.isArray(tasks)) return res.status(400).json({ error: 'tasks must be an array' });

      TaskService.bulkSyncTasks(projectId, orgId, tasks);
      
      return res.json({ success: true });
    } catch (e: any) {
      console.error('Error in TaskController.bulkSync:', e);
      return res.status(500).json({ error: e.message || 'Internal error' });
    }
  }

  static async approveTask(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const orgId = req.tenant.orgId;

      const task = TaskService.getTask(id, orgId);
      if (!task || task.orgId !== orgId) return res.status(404).json({ error: 'Task not found' });

      // Actor is user id or email
      const actor = req.tenant.email || req.tenant.userId || 'system';
      
      const updatedTask = TaskService.updateTaskStatus(id, orgId, 'queued_external', actor, [{
        type: 'CREATE_GITHUB_ISSUE',
        payload: {
          taskId: id,
          projectId: task.projectId,
          orgId: orgId
        }
      }]);

      return res.json({ success: true, task: updatedTask });
    } catch(e: any) {
      return res.status(500).json({ error: e.message || 'Error' });
    }
  }

  static async rejectTask(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const orgId = req.tenant.orgId;

      const task = TaskService.getTask(id, orgId);
      if (!task || task.orgId !== orgId) return res.status(404).json({ error: 'Task not found' });

      const actor = req.tenant.email || req.tenant.userId || 'system';
      const updatedTask = TaskService.updateTaskStatus(id, orgId, 'rejected', actor);
      return res.json({ success: true, task: updatedTask });
    } catch(e: any) {
      return res.status(500).json({ error: e.message || 'Error' });
    }
  }
}
