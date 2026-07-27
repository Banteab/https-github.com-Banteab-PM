import { Router } from 'express';
import { SecretController } from '../controllers/secret.controller.js';
import { authenticateToken, requireRole } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);
router.use(requireRole(['owner', 'admin']));

router.get('/', SecretController.list);
router.post('/', SecretController.set);
router.delete('/:id', SecretController.delete);

export default router;
