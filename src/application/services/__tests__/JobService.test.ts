/**
 * JobService tests
 * Verifies business logic and quota enforcement
 */

import { JobService } from '../JobService';
import { JobRepository } from '../../../infrastructure/persistence/JobRepository';
import { QuotaService } from '../../../infrastructure/quota/QuotaService';
import { JobStatus } from '../../../domain/enums/JobStatus';
import { prisma } from '../../../infrastructure/persistence/prisma';

describe('JobService', () => {
  let service: JobService;
  let repository: JobRepository;
  let quotaService: QuotaService;
  let testTenantId: string;

  beforeAll(async () => {
    repository = new JobRepository();
    quotaService = new QuotaService(repository);
    service = new JobService(repository, quotaService);

    const tenant = await prisma.tenant.create({
      data: {
        apiKey: `test-key-${Date.now()}`,
        name: 'Test Tenant',
      },
    });
    testTenantId = tenant.id;
  });

  afterAll(async () => {
    await prisma.job.deleteMany({ where: { tenantId: testTenantId } });
    await prisma.tenant.delete({ where: { id: testTenantId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.job.deleteMany({ where: { tenantId: testTenantId } });
  });

  describe('submitJob', () => {
    it('should create a job successfully', async () => {
      const job = await service.submitJob({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      expect(job.status).toBe(JobStatus.PENDING);
      expect(job.payload).toEqual({ action: 'test' });
    });

    it('should return existing job for duplicate idempotency key', async () => {
      const idempotencyKey = 'test-key-123';
      
      const job1 = await service.submitJob({
        tenantId: testTenantId,
        payload: { action: 'test1' },
        idempotencyKey,
      });

      const job2 = await service.submitJob({
        tenantId: testTenantId,
        payload: { action: 'test2' },
        idempotencyKey,
      });

      expect(job1.id).toBe(job2.id);
      expect(job1.payload).toEqual({ action: 'test1' }); // Original payload preserved
    });

    it('should enforce concurrency limit', async () => {
      // Create 5 running jobs
      for (let i = 0; i < 5; i++) {
        const job = await repository.create({
          tenantId: testTenantId,
          payload: { id: i },
        });
        await repository.update(job.id, {
          status: JobStatus.RUNNING,
        });
      }

      // Verify we have 5 running jobs
      const runningCount = await repository.countByTenantAndStatus(
        testTenantId,
        JobStatus.RUNNING
      );
      expect(runningCount).toBe(5);

      // 6th job should fail
      await expect(
        service.submitJob({
          tenantId: testTenantId,
          payload: { action: 'test' },
        })
      ).rejects.toThrow('Concurrency limit exceeded');
    });
  });

  describe('getJobStatus', () => {
    it('should return job by ID', async () => {
      const created = await service.submitJob({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      const found = await service.getJobStatus(created.id);
      expect(found).not.toBeNull();
      expect(found?.id).toBe(created.id);
    });

    it('should return null for non-existent job', async () => {
      const found = await service.getJobStatus('non-existent-id');
      expect(found).toBeNull();
    });
  });
});

