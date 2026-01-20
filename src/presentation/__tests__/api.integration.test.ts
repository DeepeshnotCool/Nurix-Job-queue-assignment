/**
 * API integration tests
 * Tests HTTP endpoints end-to-end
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

describe('API Integration Tests', () => {
  let app: express.Application;
  let testTenantId: string;
  let testApiKey: string;

  beforeAll(async () => {
    // Create test tenant
    const tenant = await prisma.tenant.create({
      data: {
        apiKey: `test-api-key-${Date.now()}`,
        name: 'Test Tenant',
      },
    });
    testTenantId = tenant.id;
    testApiKey = tenant.apiKey;

    // Setup Express app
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

  describe('POST /api/jobs', () => {
    it('should require authentication', async () => {
      const response = await request(app)
        .post('/api/jobs')
        .send({ payload: { test: 'data' } });

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Unauthorized');
    });

    it('should create a job with valid API key', async () => {
      const response = await request(app)
        .post('/api/jobs')
        .set('X-API-Key', testApiKey)
        .send({
          payload: { action: 'test', data: 'hello' },
        });

      expect(response.status).toBe(201);
      expect(response.body.id).toBeDefined();
      expect(response.body.status).toBe('PENDING');
      expect(response.body.createdAt).toBeDefined();
    });

    it('should validate request body', async () => {
      const response = await request(app)
        .post('/api/jobs')
        .set('X-API-Key', testApiKey)
        .send({
          invalid: 'data',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Validation error');
    });

    it('should handle idempotency key', async () => {
      const idempotencyKey = 'test-key-123';

      const response1 = await request(app)
        .post('/api/jobs')
        .set('X-API-Key', testApiKey)
        .send({
          payload: { action: 'test1' },
          idempotencyKey,
        });

      const response2 = await request(app)
        .post('/api/jobs')
        .set('X-API-Key', testApiKey)
        .send({
          payload: { action: 'test2' },
          idempotencyKey,
        });

      expect(response1.status).toBe(201);
      expect(response2.status).toBe(201);
      expect(response1.body.id).toBe(response2.body.id);
    });
  });

  describe('GET /api/jobs/:id', () => {
    it('should require authentication', async () => {
      const response = await request(app).get('/api/jobs/some-id');

      expect(response.status).toBe(401);
    });

    it('should return 404 for non-existent job', async () => {
      const response = await request(app)
        .get('/api/jobs/00000000-0000-0000-0000-000000000000')
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not Found');
    });

    it('should return job status', async () => {
      // Create a job first
      const createResponse = await request(app)
        .post('/api/jobs')
        .set('X-API-Key', testApiKey)
        .send({
          payload: { action: 'test' },
        });

      const jobId = createResponse.body.id;

      // Get job status
      const response = await request(app)
        .get(`/api/jobs/${jobId}`)
        .set('X-API-Key', testApiKey);

      expect(response.status).toBe(200);
      expect(response.body.id).toBe(jobId);
      expect(response.body.status).toBe('PENDING');
      expect(response.body.payload).toEqual({ action: 'test' });
    });
  });
});

