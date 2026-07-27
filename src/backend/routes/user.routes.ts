import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';

const router = Router();

router.post('/', UserController.create);
router.post('/login', UserController.login);

export default router;
