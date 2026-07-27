import { Request, Response } from 'express';
import { db } from '../db.js';
import { TaskService } from '../services/task.service.js';

export class TelegramController {
  
  static async setup(req: Request, res: Response) {
    const { projectId } = req.params;
    const project = db.prepare('SELECT telegramBotToken, orgId FROM projects WHERE id = ?').get(projectId) as any;
    
    if (!project || !project.telegramBotToken) {
      return res.status(400).json({ error: 'Telegram bot token not configured for this project' });
    }

    const webhookUrl = `${req.protocol}://${req.get('host')}/api/telegram/webhook/${projectId}`;
    console.log(`Setting webhook to: ${webhookUrl}`);
    try {
      const response = await fetch(`https://api.telegram.org/bot${project.telegramBotToken}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: webhookUrl })
      });
      
      const data = await response.json();
      res.json(data);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  }

  static async webhook(req: Request, res: Response) {
    const projectId = req.params.projectId;
    if (!projectId) return res.sendStatus(200);

    const project = db.prepare('SELECT id, orgId, telegramBotToken, syncStatus FROM projects WHERE id = ?').get(projectId) as any;
    if (!project) return res.sendStatus(200);

    const token = project.telegramBotToken;

    // Handle callback queries (Approve/Reject)
    if (req.body.callback_query) {
      const callbackQuery = req.body.callback_query;
      const data = callbackQuery.data; // e.g., 'approve_task_123'
      const chatId = callbackQuery.message.chat.id;
      const messageId = callbackQuery.message.message_id;

      let statusMessage = '';
      if (data.startsWith('approve_')) {
        const taskId = data.replace('approve_', '');
        
        // Actor is the telegram user
        const actor = callbackQuery.from?.username || callbackQuery.from?.id || 'telegram_user';
        
        TaskService.updateTaskStatus(taskId, 'approved', actor);
        statusMessage = `✅ Task approved and queued.`;

        // Enqueue Issue creation
        const { QueueService } = await import('../services/queue.service.js');
        await QueueService.enqueue('CREATE_GITHUB_ISSUE', {
          taskId: taskId,
          projectId: project.id,
          orgId: project.orgId
        });
        TaskService.updateTaskStatus(taskId, 'queued_external', 'queue.service');

      } else if (data.startsWith('reject_')) {
        const taskId = data.replace('reject_', '');
        const actor = callbackQuery.from?.username || callbackQuery.from?.id || 'telegram_user';
        
        TaskService.updateTaskStatus(taskId, 'rejected', actor);
        statusMessage = `❌ Task rejected.`;
      }

      // Enqueue the Telegram reply edit to keep the webhook processing fast
      if (statusMessage) {
        const { QueueService } = await import('../services/queue.service.js');
        await QueueService.enqueue('SEND_TELEGRAM_NOTIFICATION', {
           token,
           type: 'ANSWER_CALLBACK',
           callbackQueryId: callbackQuery.id,
           statusMessage,
           chatId,
           messageId,
           originalText: callbackQuery.message.text
        });
      }
      return res.sendStatus(200);
    }

    const message = req.body.message;
    if (!message || !message.text) return res.sendStatus(200);

    const chatText = message.text;
    const chatId = message.chat.id;

    console.log(`[Telegram] Message received: ${chatText}`);
    
    // Check if project is READY or PARTIAL_READY
    if (project.syncStatus !== 'READY' && project.syncStatus !== 'PARTIAL_READY') {
      const { QueueService } = await import('../services/queue.service.js');
      await QueueService.enqueue('SEND_TELEGRAM_NOTIFICATION', {
         token,
         type: 'SEND_MESSAGE_SIMPLE',
         chatId,
         text: '⚠️ Project setup is not complete. Please wait for the repository sync to finish.'
      });
      return res.sendStatus(200);
    }

    try {
      // Create draft task
      const task = await TaskService.createDraftTask(chatText, project.id, project.orgId);

      // Send Confirmation back to Telegram with Inline Keyboard
      const replyText = `🎯 <b>Draft Task Created:</b> ${task.title}\n\n<i>${task.description}</i>\n\n<b>Role:</b> ${task.role}\n<b>Estimated Hours:</b> ${task.estimatedHours}\n<b>Confidence:</b> ${(task.confidenceScore * 100).toFixed(0)}%\n<b>Files:</b> ${(task.files || []).join(', ')}`;
      
      const { QueueService } = await import('../services/queue.service.js');
      await QueueService.enqueue('SEND_TELEGRAM_NOTIFICATION', {
         token,
         type: 'SEND_MESSAGE',
         chatId,
         text: replyText,
         taskId: task.taskId
      });

      res.status(200).send('OK');
    } catch (error) {
      console.error('[Telegram] Error:', error);
      res.sendStatus(200); // Always ack Telegram quickly
    }
  }
}

