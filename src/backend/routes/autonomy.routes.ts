import { Router } from 'express';
import { AutonomyController } from '../controllers/autonomy.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.post('/evaluate-trust/:projectId', AutonomyController.evaluateTrust);
router.get('/status/:projectId', AutonomyController.getStatus);
router.post('/execute/:actionId', AutonomyController.executeControlledAction);

export default router;
