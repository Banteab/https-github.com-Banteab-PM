import { Router } from 'express';
import { OutcomeController } from '../controllers/outcome.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.post('/evaluate/:actionId', OutcomeController.evaluateAction);
router.get('/project/:projectId', OutcomeController.getProjectOutcomes);
router.get('/project/:projectId/report', OutcomeController.getReliabilityReport);

export default router;
