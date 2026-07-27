import { db } from './src/backend/db';
console.log(db.prepare("SELECT id, orgId, name FROM projects").all());
