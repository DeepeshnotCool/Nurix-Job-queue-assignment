/**
 * Global error handler middleware
 * Handles errors and returns consistent JSON responses
 */

import { Request, Response, NextFunction } from 'express';
import { Logger } from '../../infrastructure/logging/Logger';

const logger = new Logger('error-handler');

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Log error with structured format
  logger.error('Request error', err, {
    path: req.path,
    method: req.method,
    tenantId: req.tenant?.id,
    requestId: (req as any).requestId,
  });

  // Handle known error types
  if (err.message.includes('Rate limit exceeded')) {
    res.status(429).json({
      error: 'Too Many Requests',
      message: err.message,
    });
    return;
  }

  if (err.message.includes('limit exceeded')) {
    res.status(429).json({
      error: 'Too Many Requests',
      message: err.message,
    });
    return;
  }

  if (err.message.includes('idempotency key already exists')) {
    res.status(409).json({
      error: 'Conflict',
      message: err.message,
    });
    return;
  }

  // Generic error
  res.status(500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'An error occurred',
  });
}

