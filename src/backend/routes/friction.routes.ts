import { Router } from 'express';
import { FrictionController } from '../controllers/friction.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();
router.use(authenticateToken);

router.post('/project/:projectId/log', FrictionController.log);
router.get('/project/:projectId/report', FrictionController.getReport);

export default router;
