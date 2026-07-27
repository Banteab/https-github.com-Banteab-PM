import { Router } from 'express';
import { ProjectController } from '../controllers/project.controller.js';
import { authenticateToken, requireOrg } from '../middlewares/auth.middleware.js';

const router = Router();

// All project routes must be authenticated and tenant-aware
router.use(authenticateToken);
router.use(requireOrg);

router.post('/', ProjectController.create);
router.post('/sync', ProjectController.sync);
router.get('/', ProjectController.list);
router.get('/:id', ProjectController.get);
router.get('/:id/report', ProjectController.getReport);
router.get('/:id/analysis', ProjectController.getAnalysis);
router.get('/:id/actions', ProjectController.getActions);
router.get('/:id/external-logs', ProjectController.getExternalLogs);
router.get('/:id/metrics', ProjectController.getMetrics);
router.get('/:id/velocity', ProjectController.getVelocityMetrics);
router.patch('/:id', ProjectController.update);
router.post('/:id/intent', ProjectController.submitIntent);
router.delete('/:id', ProjectController.deleteProject);
router.post('/:id/test-connection', ProjectController.testConnection);
router.post('/:id/sample-task', ProjectController.generateSampleTask);
router.get('/:id/fetch-codebase', ProjectController.fetchCodebase);
router.get('/:id/fetch-local-codebase', ProjectController.fetchLocalCodebase);
router.get('/:id/repo-tree', ProjectController.fetchRepoTree);
router.post('/:id/repo-files', ProjectController.fetchRepoFiles);
router.post('/:id/sync-github-task', ProjectController.syncTaskToGitHub);
router.get('/:id/report-context', ProjectController.getReportContext);
router.get('/:id/mission-control', ProjectController.getMissionControl);
router.post('/:id/save-scan-analysis', ProjectController.saveScanAnalysis);
router.post('/:id/scan-repository', ProjectController.scanRepository);
router.get('/:id/active-jobs', ProjectController.getActiveJobs);

export default router;
