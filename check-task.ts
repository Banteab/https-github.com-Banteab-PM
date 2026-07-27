import { db } from './src/backend/db';
import { v4 as uuidv4 } from 'uuid';

try {
  const projectId = 'b73d938c-67e9-4033-b9a3-3f2f46631620';
  db.prepare(`
    INSERT INTO tasks (id, projectId, orgId, title, description, status, estimatedHours)
    VALUES (?, ?, (SELECT orgId FROM projects WHERE id = ?), ?, ?, 'pending', ?)
  `).run(
    uuidv4(),
    projectId,
    projectId,
    "Test Task",
    "Reasoning",
    5
  );
  console.log("Success");
} catch (e) {
  console.error(e);
}
