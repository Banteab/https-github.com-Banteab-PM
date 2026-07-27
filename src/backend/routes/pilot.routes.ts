import { Router } from 'express';
import { PilotController } from '../controllers/pilot.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();
router.use(authenticateToken);

router.get('/project/:projectId/report', PilotController.getReport);
router.post('/project/:projectId/sync', PilotController.logSync);

export default router;
