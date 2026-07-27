import { Router } from 'express';
import { TelegramController } from '../controllers/telegram.controller.js';

const router = Router();

// Setup route for Telegram Webhook
router.post('/setup/:projectId', TelegramController.setup);

// Public webhook route for Telegram
router.post('/webhook/:projectId', TelegramController.webhook);

export default router;
