import { Request, Response } from 'express';
import crypto from 'crypto';

export class GithubWebhookHandler {
  /**
   * Main entry point for GitHub webhooks.
   */
  static async handle(req: Request, res: Response) {
    const signature = req.headers['x-hub-signature-256'] as string;
    const event = req.headers['x-github-event'] as string;

    // 1. Validate Payload Signature
    if (!this.verifySignature(JSON.stringify(req.body), signature)) {
      console.warn('[Webhook] Invalid signature received');
      return res.status(401).send('Invalid signature');
    }

    console.log(`[Webhook] Received event: ${event}`);

    try {
      switch (event) {
        case 'push':
          await this.handlePush(req.body);
          break;
        case 'issues':
          await this.handleIssue(req.body);
          break;
        case 'installation':
          await this.handleInstallation(req.body);
          break;
        default:
          console.log(`[Webhook] Unhandled event type: ${event}`);
      }

      res.status(200).send('Event processed');
    } catch (error) {
      console.error('[Webhook] Processing error:', error);
      res.status(500).send('Internal Server Error');
    }
  }

  private static verifySignature(payload: string, signature: string): boolean {
    if (!signature) return false;
    const secret = process.env.GITHUB_WEBHOOK_SECRET || 'dev_secret';
    const hmac = crypto.createHmac('sha256', secret);
    const digest = 'sha256=' + hmac.update(payload).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest));
  }

  private static async handlePush(payload: any) {
    const repoUrl = payload.repository.html_url;
    console.log(`[Webhook] Push detected on ${repoUrl}. Triggering re-scan.`);
    // Trigger RepoIntelligence re-scan logic here
  }

  private static async handleIssue(payload: any) {
    const action = payload.action;
    const issue = payload.issue;
    console.log(`[Webhook] Issue ${action}: ${issue.title}`);
    // Sync external changes back to Firestore
  }

  private static async handleInstallation(payload: any) {
    const action = payload.action;
    const installationId = payload.installation.id;
    console.log(`[Webhook] Installation ${action}: ID ${installationId}`);
    // Store installation info for API calls
  }
}
