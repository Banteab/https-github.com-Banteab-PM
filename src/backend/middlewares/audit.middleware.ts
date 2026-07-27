import { Response, NextFunction } from 'express';
import { db } from '../db.js';
import { AuthenticatedRequest } from './auth.middleware.js';
import { v4 as uuidv4 } from 'uuid';

export const auditRequest = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const startTime = Date.now();
  const originalEnd = res.end;

  // Clone payload and sanitize (prevent sensitive data leaks)
  const sanitize = (obj: any) => {
    if (!obj) return null;
    const clone = JSON.parse(JSON.stringify(obj));
    const sensitiveKeys = ['password', 'token', 'githubAccessToken', 'secret', 'key'];
    
    const walk = (item: any) => {
      if (typeof item !== 'object' || item === null) return;
      for (const key of Object.keys(item)) {
        if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
          item[key] = '********';
        } else {
          walk(item[key]);
        }
      }
    };
    walk(clone);
    return clone;
  };

  const payload = req.method !== 'GET' ? sanitize(req.body) : null;

  // @ts-ignore
  res.end = function (...args: any[]) {
    const duration = Date.now() - startTime;
    const userId = req.user?.id || null;
    const orgId = req.tenant?.orgId || null;

    try {
      db.prepare(`
        INSERT INTO request_audit_logs (
          id, orgId, userId, method, path, status, duration, ip, userAgent, payload
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(),
        orgId,
        userId,
        req.method,
        req.path,
        res.statusCode,
        duration,
        req.ip || req.get('x-forwarded-for') || '',
        req.get('user-agent') || '',
        payload ? JSON.stringify(payload) : null
      );
    } catch (e) {
      console.error('[Audit] Failed to log request:', e);
    }

    // Update session last seen
    if (userId && orgId) {
      try {
        db.prepare('UPDATE actor_sessions SET lastSeen = CURRENT_TIMESTAMP WHERE userId = ? AND orgId = ?')
          .run(userId, orgId);
        
        // If no rows affected, insert (upsert pattern)
        const check = db.prepare('SELECT 1 FROM actor_sessions WHERE userId = ? AND orgId = ?').get(userId, orgId);
        if (!check) {
          db.prepare('INSERT INTO actor_sessions (id, userId, orgId, ip, userAgent) VALUES (?, ?, ?, ?, ?)')
            .run(uuidv4(), userId, orgId, req.ip, req.get('user-agent'));
        }
      } catch (e) {}
    }

    return originalEnd.apply(this, args);
  };

  next();
};
