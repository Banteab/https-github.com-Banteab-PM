import fs from 'fs';
import { execSync } from 'child_process';
try {
  console.log(execSync('ls -la /root/.pm2/logs').toString());
} catch (e) { console.error(e.message); }
try {
  console.log(execSync('cat ~/.pm2/logs/*-out.log | tail -n 100').toString());
} catch(e) { console.error(e.message); }
try {
  console.log(execSync('cat ~/.pm2/logs/*-error.log | tail -n 100').toString());
} catch(e) { console.error(e.message); }
