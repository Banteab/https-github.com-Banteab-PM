import { Router } from 'express';
import { AdoptionController } from '../controllers/adoption.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();
router.use(authenticateToken);

router.get('/project/:projectId/report', AdoptionController.getReport);
router.post('/action/:actionId/override', AdoptionController.logOverride);

export default router;
