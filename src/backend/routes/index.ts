import { Router } from 'express';
import { authenticate, requireTenant } from '../middlewares/auth.middleware.js';
import { auditRequest } from '../middlewares/audit.middleware.ts';

import authRoutes from './auth.routes.js';
import onboardingRoutes from './onboarding.routes.js';
import saasRoutes from './saas.routes.js';
import workspaceRoutes from './workspace.routes.js';
import userRoutes from './user.routes.js';
import projectRoutes from './project.routes.js';
import aiRoutes from './ai.routes.js';
import taskRoutes from './task.routes.js';
import githubRoutes from './github.routes.js';
import actionRoutes from './action.routes.js';
import outcomeRoutes from './outcome.routes.js';
import adoptionRoutes from './adoption.routes.js';
import pilotRoutes from './pilot.routes.js';
import frictionRoutes from './friction.routes.js';
import validationRoutes from './validation.routes.js';
import teamRoutes from './team.routes.js';
import secretRoutes from './secret.routes.js';
import systemRoutes from './system.routes.js';
import sandboxRoutes from './sandbox.routes.js';
import telegramRoutes from './telegram.routes.js';
import webhookRoutes from './webhook.routes.js';

const router = Router();

// 1. OPEN ROUTES
router.use('/auth', authRoutes);
router.use('/webhooks', webhookRoutes); // Webhooks manage their own auth or are public

// 2. AUTHENTICATED (USER ONLY)
router.use(authenticate);
router.use(auditRequest);

router.use('/onboarding', onboardingRoutes);
router.use('/users', userRoutes);
router.use('/github', githubRoutes); // Move here to allow setup before tenant select

// 3. TENANT ISOLATED (ORG CONTEXT REQUIRED)
router.use(requireTenant);

router.use('/saas', saasRoutes);
router.use('/workspaces', workspaceRoutes);
router.use('/projects', projectRoutes);
router.use('/ai', aiRoutes);
router.use('/tasks', taskRoutes);
router.use('/actions', actionRoutes);
router.use('/outcomes', outcomeRoutes);
router.use('/adoption', adoptionRoutes);
router.use('/pilot', pilotRoutes);
router.use('/friction', frictionRoutes);
router.use('/validation', validationRoutes);
router.use('/team', teamRoutes);
router.use('/secrets', secretRoutes);
router.use('/system', systemRoutes);
router.use('/sandbox', sandboxRoutes);
router.use('/telegram', telegramRoutes);

export default router;

