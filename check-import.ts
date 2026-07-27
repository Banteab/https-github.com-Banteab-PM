async function run() {
  try {
    const { ExecutionPlanningService } = await import('./src/backend/services/executionPlanning.service.ts');
    console.log(ExecutionPlanningService);
  } catch(e) {
    console.error(e);
  }
}
run();
