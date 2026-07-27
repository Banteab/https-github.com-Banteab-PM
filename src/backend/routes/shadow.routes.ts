import { Router } from 'express';
import { ShadowController } from '../controllers/shadow.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.get('/:projectId/comparison', ShadowController.getComparison);
router.post('/run-analysis', ShadowController.runManualAnalysis);

export default router;
