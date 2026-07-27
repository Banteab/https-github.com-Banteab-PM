import { Router } from 'express';
import { TeamController } from '../controllers/team.controller.js';
import { authenticateToken, requireRole, requireOrg } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticateToken);

router.get('/members', TeamController.listMembers);
router.post('/invite', requireOrg, TeamController.inviteMember);
router.post('/accept', TeamController.acceptInvite);
router.delete('/members/:userId', requireRole(['owner', 'admin']), TeamController.removeMember);

export default router;
