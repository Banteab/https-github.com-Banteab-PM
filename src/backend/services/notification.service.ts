import { ActionEngine } from '../actions/action.engine.js';
import { db } from '../db.js';

export class NotificationService {
  static async sendTelegramAlert(projectId: string, orgId: string, message: string) {
    try {
      await ActionEngine.executeAction({
        projectId,
        orgId,
        actionType: 'SEND_ALERT',
        targetSystem: 'telegram',
        payload: { message },
        confidence: 1.0 // Manual system alerts have max confidence
      });
    } catch (e) {
      console.error('Failed to send Telegram alert:', e);
    }
  }

  static async sendTaskNotification(projectId: string, orgId: string, taskTitle: string) {
    await this.sendTelegramAlert(projectId, orgId, `🆕 New task created: <b>${taskTitle}</b>`);
  }

  static async sendBlockerAlert(projectId: string, orgId: string, taskTitle: string, reason: string) {
    await this.sendTelegramAlert(projectId, orgId, `🚧 <b>BLOCKER DETECTED</b> in task <u>${taskTitle}</u>\nReason: ${reason}`);
  }

  static async sendDailySummary(projectId: string, orgId: string, summary: string) {
    try {
      await ActionEngine.executeAction({
        projectId,
        orgId,
        actionType: 'SEND_SUMMARY',
        targetSystem: 'telegram',
        payload: { summary },
        confidence: 1.0
      });
    } catch (e) {
      console.error('Failed to send Telegram summary:', e);
    }
  }
}
