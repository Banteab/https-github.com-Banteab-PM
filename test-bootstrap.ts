import { initDb } from './src/backend/db.js';
import { ProjectBootstrapperService } from './src/backend/services/projectBootstrapper.service.js';

async function run() {
  initDb(); // Initialize sqlite
  try {
     const val = await ProjectBootstrapperService.bootstrapFromIdea("demo_tenant", "Cool App", "A cool AI app");
     console.log(val);
  } catch(e: any) {
     console.error("FAIL", e);
  }
}
run();
