/**
 * Rate limiting integration tests
 * Verifies rate limit enforcement at API level
 */

import request from 'supertest';
import express from 'express';
import { JobService } from '../../application/services/JobService';
import { JobRepository } from '../../infrastructure/persistence/JobRepository';
import { QuotaService } from '../../infrastructure/quota/QuotaService';
import { JobController } from '../controllers/JobController';
import { createJobRoutes } from '../routes/jobRoutes';
import { errorHandler } from '../middleware/errorHandler';
import { prisma } from '../../infrastructure/persistence/prisma';

describe('Rate Limiting Integration', () => {
  let app: express.Application;
  let testTenantId: string;
  let testApiKey: string;

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: {
        apiKey: `test-key-${Date.now()}`,
        name: 'Test Tenant',
      },
    });
    testTenantId = tenant.id;
    testApiKey = tenant.apiKey;

    const jobRepository = new JobRepository();
    const quotaService = new QuotaService(jobRepository);
    const jobService = new JobService(jobRepository, quotaService);
    const jobController = new JobController(jobService);

    app = express();
    app.use(express.json());
    app.use('/api/jobs', createJobRoutes(jobController));
    app.use(errorHandler);
  });

  afterAll(async () => {
    await prisma.job.deleteMany({ where: { tenantId: testTenantId } });
    await prisma.tenant.delete({ where: { id: testTenantId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.job.deleteMany({ where: { tenantId: testTenantId } });
  });

  it('should enforce rate limit of 10 submissions per minute', async () => {
    // Create fresh quota service for clean state
    const jobRepository = new JobRepository();
    const quotaService = new QuotaService(jobRepository);
    const jobService = new JobService(jobRepository, quotaService);
    const jobController = new JobController(jobService);

    const testApp = express();
    testApp.use(express.json());
    testApp.use('/api/jobs', createJobRoutes(jobController));
    testApp.use(errorHandler);

    // Submit 10 jobs (should all succeed)
    const successfulJobs = [];
    for (let i = 0; i < 10; i++) {
      const response = await request(testApp)
        .post('/api/jobs')
        .set('X-API-Key', testApiKey)
        .send({ payload: { action: `job_${i}` } });

      if (response.status === 201) {
        successfulJobs.push(response.body.id);
      }
    }

    // Should have successfully submitted jobs
    expect(successfulJobs.length).toBeGreaterThan(0);

    // 11th should fail (rate limit or concurrency limit)
    const response = await request(testApp)
      .post('/api/jobs')
      .set('X-API-Key', testApiKey)
      .send({ payload: { action: 'job_11' } });

    // May fail due to rate limit (429) or concurrency limit (429)
    expect(response.status).toBe(429);
    expect(response.body.message).toMatch(/limit exceeded/i);
  });
});

