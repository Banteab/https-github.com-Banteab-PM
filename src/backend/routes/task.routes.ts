import { Router } from 'express';
import { TaskController } from '../controllers/task.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.get('/', TaskController.getTasks);
router.get('/project/:projectId', TaskController.getTasksByProjectId);
router.post('/sync', TaskController.bulkSync);
router.get('/:id', TaskController.getTask);
router.get('/:id/history', TaskController.getTaskHistory);
router.post('/:id/approve', TaskController.approveTask);
router.post('/:id/reject', TaskController.rejectTask);

export default router;
