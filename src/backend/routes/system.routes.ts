import { Router } from 'express';
import { SystemController } from '../controllers/system.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

// SSE is public but could be secured with a token in query param
router.get('/events', SystemController.sse);

router.get('/health', SystemController.getHealth);

router.use(authenticateToken);
router.get('/logs', SystemController.getLogs);
router.get('/ai-audit', SystemController.getAiAudit);
router.post('/replay', SystemController.replayJob);

export default router;
