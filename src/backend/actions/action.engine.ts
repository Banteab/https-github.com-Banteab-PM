import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import { GithubAdapter } from '../integrations/github.adapter.js';
import { JiraAdapter } from '../integrations/jira.adapter.js';
import { TelegramAdapter } from '../integrations/telegram.adapter.js';

export interface ExternalAction {
  actionId?: string;
  projectId: string;
  orgId: string;
  actionType: string;
  targetSystem: 'github' | 'jira' | 'telegram';
  payload: any;
  confidence: number;
}

export class ActionEngine {
  private static TRUST_THRESHOLD = 0.7;

  static async executeAction(action: ExternalAction) {
    // 1. Validation using CAL (Trust Layer)
    if (!this.validateAction(action)) {
      return { 
        status: 'failure', 
        system: action.targetSystem, 
        actionSummary: 'Blocked by Trust Layer: Confidence too low.',
        rawResponse: null 
      };
    }

    // 2. Fetch Project Config
    const project = db.prepare('SELECT * FROM projects WHERE id = ? AND orgId = ?').get(action.projectId, action.orgId) as any;
    if (!project) throw new Error("Project not found");

    // 3. Route to Adapter
    let result: any;
    try {
      if (action.targetSystem === 'github' && project.syncStatus !== 'READY' && project.syncStatus !== 'PARTIAL_READY') {
         return {
            status: 'failure',
            system: 'github',
            actionSummary: `Blocked: Project repository sync is insufficient (status: ${project.syncStatus}). Minimum PARTIAL_READY required.`,
            rawResponse: null
         };
      }

      switch (action.targetSystem) {
        case 'github':
          result = await this.handleGithub(project, action);
          break;
        case 'jira':
          result = await this.handleJira(project, action);
          break;
        case 'telegram':
          result = await this.handleTelegram(project, action);
          break;
        default:
          throw new Error(`Unsupported system: ${action.targetSystem}`);
      }

      // 4. Log Execution
      this.logAction(action, 'success', result);

      return {
        status: 'success',
        system: action.targetSystem,
        actionSummary: `Successfully executed ${action.actionType} on ${action.targetSystem}`,
        rawResponse: result
      };

    } catch (error: any) {
      this.logAction(action, 'failure', error.message);
      return {
        status: 'failure',
        system: action.targetSystem,
        actionSummary: `Failed to execute ${action.actionType} on ${action.targetSystem}: ${error.message}`,
        rawResponse: error.message
      };
    }
  }

  private static validateAction(action: ExternalAction): boolean {
    // Simple confidence check for now (CAL substitute)
    return action.confidence >= this.TRUST_THRESHOLD;
  }

  private static async handleGithub(project: any, action: ExternalAction) {
    if (!project.repoUrl) {
      throw new Error("GitHub repository not configured for this project.");
    }
    
    let token = project.githubAccessToken;
    if (!token && project.githubInstallationId) {
       const { GithubService } = await import('../integrations/github.service.js');
       token = await GithubService.getInstallationAccessToken(project.githubInstallationId);
    }
    
    if (!token) {
      throw new Error("GitHub integration not configured. Missing access token or installation ID.");
    }

    const adapter = new GithubAdapter(token, project.repoUrl);
    
    switch (action.actionType) {
      case 'CREATE_ISSUE':
        return await adapter.createIssue(action.payload.title, action.payload.body);
      case 'CLOSE_ISSUE':
        return await adapter.updateIssue(action.payload.issueNumber, 'closed');
      case 'COMMENT':
        return await adapter.commentOnIssue(action.payload.issueNumber, action.payload.body);
      default:
        throw new Error(`Action ${action.actionType} not supported for GitHub`);
    }
  }

  private static async handleJira(project: any, action: ExternalAction) {
    if (!project.jiraUrl || !project.jiraEmail || !project.jiraToken || !project.jiraProjectKey) {
      throw new Error("Jira integration not configured for this project.");
    }
    const adapter = new JiraAdapter(project.jiraUrl, project.jiraEmail, project.jiraToken, project.jiraProjectKey);

    switch (action.actionType) {
      case 'CREATE_TICKET':
        return await adapter.createTicket(action.payload.summary, action.payload.description);
      case 'COMMENT':
        return await adapter.addComment(action.payload.issueId, action.payload.comment);
      default:
        throw new Error(`Action ${action.actionType} not supported for Jira`);
    }
  }

  private static async handleTelegram(project: any, action: ExternalAction) {
    if (!project.telegramBotToken || !project.telegramChatId) {
      throw new Error("Telegram integration not configured for this project.");
    }
    const adapter = new TelegramAdapter(project.telegramBotToken, project.telegramChatId);

    switch (action.actionType) {
      case 'SEND_MESSAGE':
        return await adapter.sendMessage(action.payload.text);
      case 'SEND_ALERT':
        return await adapter.sendAlert(action.payload.message);
      case 'SEND_SUMMARY':
        return await adapter.sendProjectSummary(project.name, action.payload.summary);
      default:
        throw new Error(`Action ${action.actionType} not supported for Telegram`);
    }
  }

  private static logAction(action: ExternalAction, status: 'success' | 'failure', externalResponse: any) {
    db.prepare(`
      INSERT INTO external_action_logs (id, projectId, orgId, actionId, actionType, targetSystem, payload, status, externalResponse)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(),
      action.projectId,
      action.orgId,
      action.actionId || null,
      action.actionType,
      action.targetSystem,
      JSON.stringify(action.payload),
      status,
      JSON.stringify(externalResponse)
    );
  }
}
