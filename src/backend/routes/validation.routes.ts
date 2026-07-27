import { Router } from 'express';
import { ValidationController } from '../controllers/validation.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken); // Protect tests

router.post('/load', ValidationController.runLoadTest);
router.post('/billing', ValidationController.runBillingTest);
router.post('/ai', ValidationController.runAiBenchmark);
router.post('/resilience', ValidationController.runResilienceTest);
router.get('/results', ValidationController.getResults);
router.get('/score', ValidationController.getProductionScore);

export default router;
