import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';

export class TaskCalibrationService {
  /**
   * Log actual implementation results for a completed task
   */
  static logOutcome(taskId: string, orgId: string, actualHours: number, wasRejectedOrReworked: boolean) {
    const task = db.prepare('SELECT projectId FROM tasks WHERE id = ? AND orgId = ?').get(taskId, orgId) as { projectId: string } | undefined;
    if (!task) return;

    const calibration = db.prepare('SELECT * FROM task_calibration WHERE taskId = ? AND orgId = ?').get(taskId, orgId) as any;
    if (!calibration) return;

    // Calculate outcome score
    // Perfect prediction (hours match, no rework) = 1.0
    // Penalize for rework or misestimation
    let outcomeScore = 1.0;
    if (wasRejectedOrReworked) outcomeScore -= 0.5;
    
    if (calibration.predictedHours > 0) {
       const errorRatio = Math.abs(calibration.predictedHours - actualHours) / calibration.predictedHours;
       outcomeScore -= Math.min(errorRatio * 0.5, 0.5); 
    }
    
    outcomeScore = Math.max(outcomeScore, 0.0);

    db.prepare(`
      UPDATE task_calibration 
      SET actualHours = ?, outcomeScore = ?
      WHERE taskId = ? AND orgId = ?
    `).run(actualHours, outcomeScore, taskId, orgId);

    console.log(`[AI Calibration] Logged outcome for ${taskId}: score ${outcomeScore.toFixed(2)}`);
  }

  /**
   * Log fine-grained accuracy data
   */
  static logAccuracyData(taskId: string, orgId: string, actualFiles: string[], actualAssignee: string, feedbackStatus: 'approved' | 'rejected' | 'modified') {
    const task = db.prepare('SELECT affectedFiles, role, confidence FROM tasks WHERE id = ? AND orgId = ?').get(taskId, orgId) as any;
    if (!task) return;

    let predictedFiles = [];
    try {
       predictedFiles = JSON.parse(task.affectedFiles || '[]');
    } catch(e) {}
    
    // Calculate simple file overlap score
    const overlap = predictedFiles.filter((f: string) => actualFiles.includes(f)).length;
    const union = new Set([...predictedFiles, ...actualFiles]).size;
    const fileAccuracy = union === 0 ? 1.0 : overlap / union;

    const assigneeAccuracy = (task.role || '').toLowerCase() === (actualAssignee || '').toLowerCase() ? 1.0 : 0.0;
    
    // Rough accuracy average
    const accuracyScore = (fileAccuracy + assigneeAccuracy + (feedbackStatus === 'approved' ? 1.0 : 0.0)) / 3;

    db.prepare(`
        INSERT INTO task_accuracy (id, orgId, taskId, predicted_files, actual_files, predicted_assignee, actual_assignee, feedback_status, accuracy_score)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        uuidv4(),
        orgId,
        taskId,
        JSON.stringify(predictedFiles),
        JSON.stringify(actualFiles),
        task.role || 'unassigned',
        actualAssignee,
        feedbackStatus,
        accuracyScore
    );
    console.log(`[AI Accuracy] Data collected for ${taskId}: score ${accuracyScore.toFixed(2)}`);
  }
  static getProjectConfidenceModifier(projectId: string, orgId: string): number {
    // Get last 10 completed calibrations for the project
    const recent = db.prepare(`
      SELECT tc.initialConfidence, tc.outcomeScore 
      FROM task_calibration tc
      JOIN tasks t ON tc.taskId = t.id
      WHERE t.projectId = ? AND t.orgId = ? AND tc.outcomeScore IS NOT NULL
      ORDER BY tc.createdAt DESC 
      LIMIT 10
    `).all(projectId, orgId) as any[];

    if (recent.length < 3) return 1.0; // Not enough data

    let totalDelta = 0;
    for (const r of recent) {
      // Delta between what AI thought and what actually happened
      totalDelta += (r.outcomeScore - r.initialConfidence);
    }
    
    // Average delta
    const avgDelta = totalDelta / recent.length;

    // If AI is overconfident (initial > outcome), delta is negative -> modifier < 1
    // If AI is underconfident, delta is positive -> modifier > 1
    // Dampen the modifier so it doesn't swing too wildly
    const modifier = 1.0 + (avgDelta * 0.5); 
    
    return Math.max(0.6, Math.min(modifier, 1.2)); // Cap between 0.6 and 1.2
  }

  static getMetrics(projectId: string, orgId: string) {
    const stats = db.prepare(`
      SELECT 
        AVG(initialConfidence) as avgInitial,
        AVG(outcomeScore) as avgOutcome,
        COUNT(*) as totalCompleted
      FROM task_calibration tc
      JOIN tasks t ON tc.taskId = t.id
      WHERE t.projectId = ? AND t.orgId = ? AND tc.outcomeScore IS NOT NULL
    `).get(projectId, orgId) as any;

    return {
       averageInitialConfidence: stats.avgInitial || 0,
       averageActualOutcome: stats.avgOutcome || 0,
       accuracyDelta: (stats.avgOutcome || 0) - (stats.avgInitial || 0),
       totalTasksOptimized: stats.totalCompleted || 0,
       currentModifier: this.getProjectConfidenceModifier(projectId, orgId)
    };
  }
}
