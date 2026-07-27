import { Router } from 'express';
import { AiController } from '../controllers/ai.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';

const router = Router();

// AI routes must be authenticated and enforce tenant isolation
router.use(authenticateToken);

router.post('/analyze-project', AiController.analyzeProject);
router.post('/save-analysis', AiController.saveAnalysis);
router.post('/generate-tasks', AiController.generateTasks);
router.post('/save-tasks', AiController.saveTasks);
router.post('/generate-report', AiController.generateReport);
router.post('/save-report', AiController.saveReport);
router.post('/generate-actions', AiController.generateActions);
router.post('/save-actions', AiController.saveActions);
router.post('/process-commit', AiController.processCommit);

// AOC (Agent Orchestration Core) Routes
router.get('/aoc/active-dag', AiController.getActiveDag);
router.post('/aoc/generate-dag', AiController.generateDag);
router.post('/aoc/decide-gate', AiController.decideGate);
router.get('/aoc/agents', AiController.getAgents);
router.get('/aoc/messages', AiController.getMessages);

// Generic structured LLM proxy endpoint
router.post('/generate-structured', AiController.generateStructured);

export default router;
