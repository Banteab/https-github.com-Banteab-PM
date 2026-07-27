import { SimulationService } from '../services/simulation/simulation.service.js';
import { initDb } from '../db.js';

async function main() {
  console.log("INITIALIZING DB...");
  initDb();
  
  console.log("RUNNING SCENARIO A (Delay Detection)...");
  const reportA = await SimulationService.runSimulation('A');
  console.log("REPORT A:", JSON.stringify(reportA, null, 2));

  console.log("RUNNING SCENARIO D (Dependency Stalls)...");
  const reportD = await SimulationService.runSimulation('D');
  console.log("REPORT D:", JSON.stringify(reportD, null, 2));
}

main().catch(console.error);
