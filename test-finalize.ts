import { initDb } from './src/backend/db.js';
import { ProjectBootstrapperService } from './src/backend/services/projectBootstrapper.service.js';
import { RepoIntelligenceService } from './src/backend/services/repoIntelligence.service.js';
import { ProjectService } from './src/backend/services/project.service.js';
import { OrgService } from './src/backend/services/org.service.js';
import { db as firebaseDb } from './src/backend/lib/firebase-admin.js';

async function run() {
  initDb(); // Initialize sqlite
  
  const orgId = "demo_org";
  const projectName = "My Test Project 4";
  let repoInfo = { repoUrl: 'test url', repoName: projectName };
  
  try {
      const projectRef = firebaseDb.collection('projects').doc();
      await projectRef.set({
        id: projectRef.id,
        name: projectName,
        orgId: orgId,
        repoUrl: repoInfo.repoUrl,
        status: 'initializing',
        createdAt: new Date().toISOString()
      });
      console.log('Firebase insert passed');

      OrgService.syncOrganization(orgId, 'Generated Org', 'test_user_id');
      ProjectService.bulkSyncProjects(orgId, [{
        id: projectRef.id,
        name: projectName,
        description: 'New project initialized via onboarding',
        repoUrl: repoInfo.repoUrl,
        status: 'initializing'
      }]);
      console.log('SQLite sync passed');
  } catch(e: any) {
    console.error("FAIL:", e);
  }
}
run();
