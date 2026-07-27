async function run() {
  try {
    const { ExecutionPlanningService } = await import('./src/backend/services/executionPlanning.service.js');
    console.log(ExecutionPlanningService);
  } catch(e) {
    console.error(e);
  }
}
run();
