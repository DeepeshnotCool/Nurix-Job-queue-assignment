/**
 * Dashboard routes
 * Serves static dashboard files
 */

import { Router, Request, Response } from 'express';
import path from 'path';

export function createDashboardRoutes(): Router {
  const router = Router();

  // Serve dashboard HTML
  router.get('/', (_req: Request, res: Response) => {
    // Resolve from project root
    const dashboardPath = path.join(process.cwd(), 'dashboard', 'index.html');
    res.sendFile(dashboardPath);
  });

  // Serve dashboard JS
  router.get('/dashboard.js', (_req: Request, res: Response) => {
    const dashboardPath = path.join(process.cwd(), 'dashboard', 'dashboard.js');
    res.setHeader('Content-Type', 'application/javascript');
    res.sendFile(dashboardPath);
  });

  // Serve testing page
  router.get('/testing.html', (_req: Request, res: Response) => {
    const testingPath = path.join(process.cwd(), 'dashboard', 'testing.html');
    res.sendFile(testingPath);
  });

  // Serve testing JS
  router.get('/testing.js', (_req: Request, res: Response) => {
    const testingPath = path.join(process.cwd(), 'dashboard', 'testing.js');
    res.setHeader('Content-Type', 'application/javascript');
    res.sendFile(testingPath);
  });

  return router;
}

