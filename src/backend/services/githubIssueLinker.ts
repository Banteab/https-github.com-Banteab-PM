import { GithubService } from '../integrations/github.service.js';
import { db } from '../lib/firebase-admin.js';

export class GithubIssueLinker {
  /**
   * Syncs an approved task to a real GitHub issue.
   */
  static async syncTaskToGitHub(projectId: string, taskId: string) {
    const taskDoc = await db.collection('projects').doc(projectId).collection('tasks').doc(taskId).get();
    const taskData = taskDoc.data();

    if (!taskData || taskData.status !== 'approved') {
      throw new Error("Task must be in approved state to sync to GitHub");
    }

    const projectDoc = await db.collection('projects').doc(projectId).get();
    const project = projectDoc.data();

    if (!project || !project.repoUrl) {
      throw new Error("Project repository not configured");
    }

    // Capture orgId from project
    const orgId = project.orgId;

    // 1. Create GitHub Issue
    // We use the existing pushTaskToGithub method which handles the adapter logic
    await GithubService.pushTaskToGithub(projectId, orgId, taskId);

    return { success: true };
  }
}
