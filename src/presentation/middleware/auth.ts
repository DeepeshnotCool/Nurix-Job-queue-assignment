/**
 * Authentication middleware
 * Validates API key and attaches tenant to request
 */

import { Request, Response, NextFunction } from 'express';
import { TenantRepository } from '../../infrastructure/persistence/TenantRepository';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      tenant?: {
        id: string;
        apiKey: string;
        name: string;
      };
    }
  }
}

const tenantRepository = new TenantRepository();

/**
 * Middleware to authenticate requests via API key
 * Expects API key in X-API-Key header
 */
export async function authenticateApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const apiKey = req.headers['x-api-key'];

  if (!apiKey || typeof apiKey !== 'string') {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing or invalid X-API-Key header',
    });
    return;
  }

  const tenant = await tenantRepository.findByApiKey(apiKey);

  if (!tenant) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid API key',
    });
    return;
  }

  // Attach tenant to request
  req.tenant = tenant;
  next();
}

