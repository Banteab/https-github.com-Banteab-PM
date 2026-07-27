import { Router } from 'express';
import { OrgController } from '../controllers/org.controller.js';

const router = Router();

router.post('/', OrgController.create);

export default router;
