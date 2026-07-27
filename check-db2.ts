import { db } from './src/backend/db.js';
const users = db.prepare('SELECT * FROM users;').all();
const orgs = db.prepare('SELECT * FROM organizations;').all();
const memberships = db.prepare('SELECT * FROM memberships;').all();
console.log('USERS:', users);
console.log('ORGS:', orgs);
console.log('MEMBERSHIPS:', memberships);
