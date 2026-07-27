import { Router } from 'express';
import { GithubWebhookHandler } from '../controllers/webhook.controller.js';

const router = Router();

router.post('/github', (req, res) => GithubWebhookHandler.handle(req, res));

export default router;
