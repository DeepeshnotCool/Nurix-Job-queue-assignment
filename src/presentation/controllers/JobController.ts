/**
 * Job controller - thin HTTP layer
 * Delegates to service layer
 */

import { Request, Response } from 'express';
import { JobService } from '../../application/services/JobService';
import { Logger } from '../../infrastructure/logging/Logger';
import { z } from 'zod';

const logger = new Logger('job-controller');

// Validation schemas
const submitJobSchema = z.object({
  payload: z.record(z.unknown()),
  idempotencyKey: z.string().optional(),
  maxAttempts: z.number().int().min(1).max(10).optional(),
});

const jobIdSchema = z.object({
  id: z.string().uuid(),
});

export class JobController {
  constructor(private readonly jobService: JobService) {}

  /**
   * POST /jobs
   * Submit a new job
   */
  async submitJob(req: Request, res: Response): Promise<void> {
    if (!req.tenant) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { payload, idempotencyKey, maxAttempts } = req.body;

    try {
      logger.info('Submitting job', {
        tenantId: req.tenant.id,
        hasIdempotencyKey: !!idempotencyKey,
      });

      const job = await this.jobService.submitJob({
        tenantId: req.tenant.id,
        payload,
        idempotencyKey,
        maxAttempts,
      });

      logger.info('Job submitted successfully', {
        jobId: job.id,
        tenantId: req.tenant.id,
        status: job.status,
      });

      res.status(201).json({
        id: job.id,
        status: job.status,
        createdAt: job.createdAt.toISOString(),
      });
    } catch (error) {
      logger.error('Failed to submit job', error as Error, {
        tenantId: req.tenant.id,
        hasIdempotencyKey: !!idempotencyKey,
      });
      throw error; // Let error handler middleware handle it
    }
  }

  /**
   * GET /jobs/:id
   * Get job status
   */
  async getJobStatus(req: Request, res: Response): Promise<void> {
    const { id } = req.params;

    try {
      logger.info('Getting job status', {
        jobId: id,
        tenantId: req.tenant?.id,
      });

      const job = await this.jobService.getJobStatus(id);

      if (!job) {
        logger.warn('Job not found', {
          jobId: id,
          tenantId: req.tenant?.id,
        });
        res.status(404).json({
          error: 'Not Found',
          message: 'Job not found',
        });
        return;
      }

      logger.info('Job status retrieved', {
        jobId: job.id,
        status: job.status,
        tenantId: req.tenant?.id,
      });

      res.json({
        id: job.id,
        status: job.status,
        payload: job.payload,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        errorMessage: job.errorMessage,
        result: job.result,
        createdAt: job.createdAt.toISOString(),
        updatedAt: job.updatedAt.toISOString(),
        completedAt: job.completedAt?.toISOString(),
        failedAt: job.failedAt?.toISOString(),
      });
    } catch (error) {
      logger.error('Failed to get job status', error as Error, {
        jobId: id,
        tenantId: req.tenant?.id,
      });
      throw error;
    }
  }
}

// Export validation schemas for middleware
export const jobValidationSchemas = {
  submitJob: submitJobSchema,
  jobId: jobIdSchema,
};

