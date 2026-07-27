import { Router } from 'express';
import { SandboxController } from '../controllers/sandbox.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.post('/create', SandboxController.create);
router.post('/simulate', SandboxController.simulate);

export default router;
