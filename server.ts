import express from 'express';
import { createServer as createViteServer } from 'vite';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'path';
import 'dotenv/config';
import { initDb } from './src/backend/db.js';
import { initAdmin } from './src/backend/lib/firebase-admin.js';
import routes from './src/backend/routes/index.js';

async function startServer() {
  try {
    console.log('[Server] Starting initialization sequence...');
    const app = express();
    const PORT = 3000;

    // Log Environment State (Safe fields only)
    const requiredEnvVars = [
      'GITHUB_CLIENT_ID',
      'GITHUB_CLIENT_SECRET',
      'GITHUB_APP_ID',
      'GITHUB_APP_PRIVATE_KEY',
      'GITHUB_APP_WEBHOOK_SECRET',
      'JWT_SECRET',
      'APP_URL'
    ];

    const missingVars = requiredEnvVars.filter(v => !process.env[v]);
    if (missingVars.length > 0) {
      console.warn(`[Server] WARNING: Missing required environment variables: ${missingVars.join(', ')}`);
      console.warn(`[Server] Some features may not work until these are set in the Settings menu.`);
    }

    // Runtime Debug Logs (as requested)
    console.log("[Server] Runtime Env Check:");
    console.log(" - GITHUB_CLIENT_ID:", process.env.GITHUB_CLIENT_ID ? "PRESENT (length: " + process.env.GITHUB_CLIENT_ID.length + ")" : "MISSING");
    console.log(" - GITHUB_CLIENT_SECRET:", process.env.GITHUB_CLIENT_SECRET ? "PRESENT" : "MISSING");
    console.log(" - JWT_SECRET:", process.env.JWT_SECRET ? "PRESENT" : "MISSING");
    console.log(" - APP_URL:", process.env.APP_URL || "MISSING");

    console.log(`[Server] Port: ${PORT}`);
    console.log(`[Server] Node Env: ${process.env.NODE_ENV}`);
    console.log(`[Server] AI Key Present: ${!!process.env.GEMINI_API_KEY}`);
    
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.length > 8) {
       const key = process.env.GEMINI_API_KEY;
       console.log(`[Server] AI Key Format: ${key.substring(0, 4)}...${key.substring(key.length - 4)}`);
    }

    app.use(cors());
    app.use(cookieParser());
    app.use(express.json());
    
    // Request Logger
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        const duration = Date.now() - start;
        if (res.statusCode >= 400) {
          console.error(`[API] ${req.method} ${req.url} -> ${res.statusCode} (${duration}ms)`);
        } else if (req.url.startsWith('/api')) {
          console.log(`[API] ${req.method} ${req.url} -> ${res.statusCode} (${duration}ms)`);
        }
      });
      next();
    });
    
    // Add CSP header middleware
    app.use((req, res, next) => {
      res.setHeader(
        "Content-Security-Policy",
        `
        default-src 'self';
        script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:;
        style-src 'self' 'unsafe-inline' https:;
        img-src 'self' data: https:;
        connect-src 'self' https: wss: *.googleapis.com *.firebaseio.com *.firebaseapp.com;
        frame-src 'self' https://github.com *.firebaseapp.com *.googleapis.com;
        worker-src 'self' blob:;
        `.replace(/\s+/g, ' ').trim()
      );
      next();
    });

    // Initialize SQLite Database schema
    initDb();
    initAdmin();

    // Start background processors
    try {
      const { QueueService } = await import('./src/backend/services/queue.service.js');
      const { OutboxService } = await import('./src/backend/services/outbox.service.js');
      const { IntegrityService } = await import('./src/backend/services/integrity.service.js');
      
      await QueueService.startWorker();
      OutboxService.startProcessor();
      IntegrityService.startWorker();
      
      console.log('[Server] Background processors started');
    } catch (e) {
      console.warn('[Server] Failed to start background processors', e);
    }

    // Fallback for health check
    app.get('/api/health', (req, res) => {
      res.json({ status: 'ok' });
    });

    // API Routes
    app.use('/api', routes);

    // Catch-all for API routes that didn't match
    app.all('/api/*', (req, res) => {
      res.status(404).json({ error: `API route not found: ${req.method} ${req.url}` });
    });

    // Vite middleware for frontend development
    if (process.env.NODE_ENV !== 'production') {
      console.log('[Server] Running in Development mode with Vite Middleware');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      console.log('[Server] Running in Production mode');
      // Production serving
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[Server] Autonomous Command Center live at http://0.0.0.0:${PORT}`);
    });
  } catch (error) {
    console.error('[Server] CRITICAL BOOT FAILURE:', error);
    process.exit(1);
  }
}

// Global Rejection Handlers
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Server] Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[Server] Uncaught Exception:', error);
});

startServer();
