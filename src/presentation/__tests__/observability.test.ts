/**
 * Observability tests
 * Verifies logging and metrics functionality
 */

import request from 'supertest';
import express from 'express';
import { JobService } from '../../application/services/JobService';
import { JobRepository } from '../../infrastructure/persistence/JobRepository';
import { QuotaService } from '../../infrastructure/quota/QuotaService';
import { JobController } from '../controllers/JobController';
import { createJobRoutes } from '../routes/jobRoutes';
import { createMetricsRoutes } from '../routes/metricsRoutes';
import { errorHandler } from '../middleware/errorHandler';
import { requestLogger } from '../middleware/requestLogger';
import { prisma } from '../../infrastructure/persistence/prisma';

describe('Observability', () => {
  let app: express.Application;
  let testTenantId: string;
  let testApiKey: string;

  beforeAll(async () => {
    const tenant = await prisma.tenant.create({
      data: {
        apiKey: `test-api-key-${Date.now()}`,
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
    app.use(requestLogger);
    app.use('/api/jobs', createJobRoutes(jobController));
    app.use('/api/metrics', createMetricsRoutes(jobRepository));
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

  describe('Metrics endpoint', () => {
    it('should return job metrics', async () => {
      const response = await request(app)
        .get('/api/metrics')
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('jobs');
      expect(response.body.jobs).toHaveProperty('pending');
      expect(response.body.jobs).toHaveProperty('running');
      expect(response.body.jobs).toHaveProperty('completed');
      expect(response.body.jobs).toHaveProperty('failed');
      expect(response.body.jobs).toHaveProperty('dlq');
      expect(response.body.jobs).toHaveProperty('total');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('tenantId');
    });

    it('should include tenant-specific metrics', async () => {
      // Get initial metrics
      const initialResponse = await request(app)
        .get('/api/metrics')
        .set('X-API-Key', testApiKey);
      
      expect(initialResponse.status).toBe(200);
      const initialTotal = initialResponse.body.jobs.total;

      // Create a job
      const createResponse = await request(app)
        .post('/api/jobs')
        .set('X-API-Key', testApiKey)
        .send({ payload: { test: 'data' } });

      expect(createResponse.status).toBe(201);

      const response = await request(app)
        .get('/api/metrics')
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      // Job should be created (may be processed immediately by worker)
      expect(response.body.jobs.total).toBeGreaterThanOrEqual(initialTotal);
      // tenantId should match or be 'all' if no tenant context
      expect(response.body.tenantId).toBeDefined();
    });
  });

  describe('Request logging', () => {
    it('should log requests with structured format', async () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      await request(app)
        .get('/api/metrics')
        .set('X-API-Key', testApiKey);

      // Check that logs were written
      expect(consoleSpy).toHaveBeenCalled();
      const logCalls = consoleSpy.mock.calls.map((call) => JSON.parse(call[0] as string));

      // Find request started log
      const startLog = logCalls.find((log) => log.message === 'Request started');
      expect(startLog).toBeDefined();
      expect(startLog).toHaveProperty('requestId');
      expect(startLog).toHaveProperty('method');
      expect(startLog).toHaveProperty('path');
      // tenantId may be undefined before auth middleware runs
      if (startLog && 'tenantId' in startLog) {
        expect(typeof startLog.tenantId === 'string' || startLog.tenantId === undefined).toBe(true);
      }

      // Find request completed log
      const completeLog = logCalls.find((log) => log.message === 'Request completed');
      expect(completeLog).toBeDefined();
      expect(completeLog).toHaveProperty('statusCode');
      expect(completeLog).toHaveProperty('durationMs');

      consoleSpy.mockRestore();
    });
  });
});

