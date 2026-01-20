/**
 * Job routes
 * Defines HTTP endpoints for job operations
 */

import { Router } from 'express';
import { JobController, jobValidationSchemas } from '../controllers/JobController';
import { authenticateApiKey } from '../middleware/auth';
import { validateBody, validateParams } from '../middleware/validation';

export function createJobRoutes(jobController: JobController): Router {
  const router = Router();

  // POST /jobs - Submit job
  router.post(
    '/',
    authenticateApiKey,
    validateBody(jobValidationSchemas.submitJob),
    (req, res, next) => {
      jobController.submitJob(req, res).catch(next);
    }
  );

  // GET /jobs/:id - Get job status
  router.get(
    '/:id',
    authenticateApiKey,
    validateParams(jobValidationSchemas.jobId),
    (req, res, next) => {
      jobController.getJobStatus(req, res).catch(next);
    }
  );

  return router;
}

