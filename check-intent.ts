import { ProjectController } from './src/backend/controllers/project.controller.js';

const req = {
  params: { id: 'b73d938c-67e9-4033-b9a3-3f2f46631620' },
  body: { intent: "Test intent" },
  tenant: { orgId: 'c1a3601f-5d37-47c0-8f48-6398da683257' }
};

const res = {
  status: (code) => { console.log('Status:', code); return res; },
  json: (data) => { console.log('JSON:', data); }
};

ProjectController.submitIntent(req as any, res as any).catch(console.error);
