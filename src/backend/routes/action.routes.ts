import { Router } from 'express';
import { ActionController } from '../controllers/action.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.post('/:id/accept', ActionController.acceptAction);
router.post('/:id/reject', ActionController.rejectAction);
router.post('/:id/execute', ActionController.executeAction); // Optional safe execution

export default router;
