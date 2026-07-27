import { Request, Response } from 'express';
import { ProjectBootstrapperService } from '../services/projectBootstrapper.service.js';
import { RepoIntelligenceService } from '../services/repoIntelligence.service.js';
import { ProjectService } from '../services/project.service.js';
import { OrgService } from '../services/org.service.js';
import { db } from '../lib/firebase-admin.js';

export class OnboardingController {
  /**
   * Step 1: Bootstrap a new project idea.
   */
  static async bootstrapIdea(req: Request, res: Response) {
    const { orgId, projectName, description } = req.body;
    
    try {
      const architecture = await ProjectBootstrapperService.bootstrapFromIdea(orgId, projectName, description);
      res.json(architecture);
    } catch (error) {
      console.error('[Onboarding] Architecture generation failed:', error);
      res.status(500).json({ error: 'Failed to generate project structure' });
    }
  }

  /**
   * Step 2: Initialize repo and project records.
   */
  static async finalizeOnboarding(req: Request, res: Response) {
    const { orgId, projectName, architecture, isNew } = req.body;
    
    try {
      let repoInfo = { repoUrl: req.body.repoUrl, repoName: projectName };
      
      if (isNew) {
        repoInfo = await ProjectBootstrapperService.createRepository(orgId, projectName, architecture);
      }

      // Create Project Record in Firestore
      const projectRef = db.collection('projects').doc();
      await projectRef.set({
        id: projectRef.id,
        name: projectName,
        orgId: orgId,
        repoUrl: repoInfo.repoUrl,
        status: 'initializing',
        createdAt: new Date().toISOString()
      });

      // Also save to backend SQLite
      OrgService.syncOrganization(orgId, 'Generated Org', (req as any).user?.id);
      ProjectService.bulkSyncProjects(orgId, [{
        id: projectRef.id,
        name: projectName,
        description: 'New project initialized via onboarding',
        repoUrl: repoInfo.repoUrl,
        status: 'initializing'
      }]);

      // Trigger Repo Scanned Intelligence
      if (repoInfo.repoUrl) {
        await RepoIntelligenceService.buildProjectMap(projectRef.id, repoInfo.repoUrl, orgId);
        await projectRef.update({ status: 'active' });
      }

      res.json({ projectId: projectRef.id, repoUrl: repoInfo.repoUrl });
    } catch (error: any) {
      console.error('[Onboarding] Finalization failed:', error);
      res.status(500).json({ error: error.message || 'Failed to finalize project setup' });
    }
  }
}
