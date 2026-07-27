import { Router } from 'express';
import { OnboardingController } from '../controllers/onboarding.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.post('/bootstrap', OnboardingController.bootstrapIdea);
router.post('/finalize', OnboardingController.finalizeOnboarding);

export default router;
