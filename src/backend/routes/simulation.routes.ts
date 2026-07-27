import { Router } from 'express';
import { SimulationController } from '../controllers/simulation.controller.js';

const router = Router();

router.post('/run', SimulationController.run);
router.post('/run-all', SimulationController.runAll);

export default router;
