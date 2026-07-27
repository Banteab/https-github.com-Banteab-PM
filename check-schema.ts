import { db } from './src/backend/db.js';
console.log(db.prepare("PRAGMA table_info(tasks)").all());
