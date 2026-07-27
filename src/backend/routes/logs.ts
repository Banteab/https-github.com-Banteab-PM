import fs from 'fs';
import express from 'express';

export function getLogs(req, res) {
   // if pm2 logs are stored in ~/.pm2/logs
   try {
     const files = fs.readdirSync('/root/.pm2/logs');
     res.json(files);
   } catch(e) {
     res.json({error: e.message});
   }
}
