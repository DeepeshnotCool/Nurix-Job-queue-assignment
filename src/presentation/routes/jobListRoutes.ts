/**
 * Job list routes
 * Returns lists of jobs for dashboard
 */

import { Router, Request, Response } from 'express';
import { IJobRepository } from '../../application/interfaces/IJobRepository';
import { JobStatus } from '../../domain/enums/JobStatus';
import { Logger } from '../../infrastructure/logging/Logger';

const logger = new Logger('job-list');

export function createJobListRoutes(jobRepository: IJobRepository): Router {
  const router = Router();

  /**
   * GET /api/jobs/list/:status
   * Get list of jobs by status
   */
  router.get('/list/:status', async (req: Request, res: Response) => {
    try {
      const status = req.params.status.toUpperCase() as JobStatus;
      const limit = parseInt(req.query.limit as string) || 50;

      if (!Object.values(JobStatus).includes(status)) {
        res.status(400).json({
          error: 'Invalid status',
          message: `Status must be one of: ${Object.values(JobStatus).join(', ')}`,
        });
        return;
      }

      const tenantId = req.tenant?.id || '';
      const jobs = await jobRepository.findByTenantAndStatus(tenantId, status, limit);

      logger.info('Job list retrieved', {
        status,
        count: jobs.length,
        tenantId: tenantId || 'all',
      });

      res.json({
        jobs: jobs.map((job) => ({
          id: job.id,
          status: job.status,
          attempts: job.attempts,
          maxAttempts: job.maxAttempts,
          errorMessage: job.errorMessage,
          createdAt: job.createdAt.toISOString(),
          updatedAt: job.updatedAt.toISOString(),
          completedAt: job.completedAt?.toISOString(),
          failedAt: job.failedAt?.toISOString(),
        })),
        count: jobs.length,
      });
    } catch (error) {
      logger.error('Failed to get job list', error as Error, {
        status: req.params.status,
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

