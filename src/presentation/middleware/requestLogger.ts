/**
 * Request logging middleware
 * Logs HTTP requests with structured format
 */

import { Request, Response, NextFunction } from 'express';
import { Logger } from '../../infrastructure/logging/Logger';

// Create API logger instance
const apiLogger = new Logger('api-server');

/**
 * Middleware to log HTTP requests
 * Logs method, path, status, duration, and tenant info
 */
export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const startTime = Date.now();
  const requestId = `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Attach request ID to request for correlation
  (req as any).requestId = requestId;

  // Log request start
  apiLogger.info('Request started', {
    requestId,
    method: req.method,
    path: req.path,
    tenantId: req.tenant?.id,
  });

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - startTime;

    apiLogger.info('Request completed', {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: duration,
      tenantId: req.tenant?.id,
    });
  });

  next();
}

