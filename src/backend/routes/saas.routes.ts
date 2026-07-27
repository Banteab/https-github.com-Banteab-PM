import { Router } from 'express';
import { SaaSController } from '../controllers/saas.controller.js';
import { authenticateToken, requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);
router.get('/details', SaaSController.getOrgDetails);
router.post('/plan', requireRole(['owner', 'admin']), SaaSController.updatePlan);

export default router;
