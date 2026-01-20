/**
 * Metrics routes
 * Simple observability endpoint
 */

import { Router, Request, Response } from 'express';
import { IJobRepository } from '../../application/interfaces/IJobRepository';
import { JobStatus } from '../../domain/enums/JobStatus';
import { Logger } from '../../infrastructure/logging/Logger';

const logger = new Logger('metrics');

export function createMetricsRoutes(jobRepository: IJobRepository): Router {
  const router = Router();

  router.get('/', async (req: Request, res: Response) => {
    try {
      const tenantId = req.tenant?.id || '';

      logger.info('Metrics requested', {
        tenantId: tenantId || 'all',
      });

      // Get counts by status (simplified - in production, use aggregation)
      const [pending, running, completed, failed, dlq] = await Promise.all([
        jobRepository.countByTenantAndStatus(tenantId, JobStatus.PENDING),
        jobRepository.countByTenantAndStatus(tenantId, JobStatus.RUNNING),
        jobRepository.countByTenantAndStatus(tenantId, JobStatus.COMPLETED),
        jobRepository.countByTenantAndStatus(tenantId, JobStatus.FAILED),
        jobRepository.countByTenantAndStatus(tenantId, JobStatus.DLQ),
      ]);

      const metrics = {
        jobs: {
          pending,
          running,
          completed,
          failed,
          dlq,
          total: pending + running + completed + failed + dlq,
        },
        timestamp: new Date().toISOString(),
        tenantId: tenantId || 'all',
      };

      logger.info('Metrics retrieved', {
        tenantId: tenantId || 'all',
        totalJobs: metrics.jobs.total,
      });

      res.json(metrics);
    } catch (error) {
      logger.error('Failed to get metrics', error as Error, {
        tenantId: req.tenant?.id,
      });
      res.status(500).json({
        error: 'Internal Server Error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  return router;
}

