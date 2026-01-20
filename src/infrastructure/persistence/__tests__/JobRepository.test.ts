/**
 * JobRepository tests
 * Verifies persistence layer functionality
 */

import { JobRepository } from '../JobRepository';
import { JobStatus } from '../../../domain/enums/JobStatus';
import { prisma } from '../prisma';

describe('JobRepository', () => {
  let repository: JobRepository;
  let testTenantId: string;

  beforeAll(async () => {
    repository = new JobRepository();
    // Create test tenant
    const tenant = await prisma.tenant.create({
      data: {
        apiKey: `test-key-${Date.now()}`,
        name: 'Test Tenant',
      },
    });
    testTenantId = tenant.id;
  });

  afterAll(async () => {
    // Cleanup
    await prisma.job.deleteMany({ where: { tenantId: testTenantId } });
    await prisma.tenant.delete({ where: { id: testTenantId } });
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    // Clean jobs before each test
    await prisma.job.deleteMany({ where: { tenantId: testTenantId } });
  });

  describe('create', () => {
    it('should create a job with PENDING status', async () => {
      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      expect(job.status).toBe(JobStatus.PENDING);
      expect(job.attempts).toBe(0);
      expect(job.maxAttempts).toBe(3);
      expect(job.payload).toEqual({ action: 'test' });
    });

    it('should enforce idempotency at database level', async () => {
      const idempotencyKey = 'unique-key-1';
      
      const job1 = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
        idempotencyKey,
      });

      await expect(
        repository.create({
          tenantId: testTenantId,
          payload: { action: 'test2' },
          idempotencyKey,
        })
      ).rejects.toThrow('idempotency key already exists');

      // First job should still exist
      const found = await repository.findById(job1.id);
      expect(found).not.toBeNull();
      expect(found?.payload).toEqual({ action: 'test' });
    });
  });

  describe('leaseJob', () => {
    it('should atomically lease a PENDING job', async () => {
      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      const leaseUntil = new Date(Date.now() + 30000);
      const leased = await repository.leaseJob(job.id, 'worker-1', leaseUntil);

      expect(leased).not.toBeNull();
      expect(leased?.status).toBe(JobStatus.RUNNING);
      expect(leased?.workerId).toBe('worker-1');
      expect(leased?.leaseUntil).toEqual(leaseUntil);
    });

    it('should prevent double-leasing', async () => {
      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      const leaseUntil = new Date(Date.now() + 30000);
      const leased1 = await repository.leaseJob(job.id, 'worker-1', leaseUntil);
      expect(leased1).not.toBeNull();

      // Try to lease again - should fail
      const leased2 = await repository.leaseJob(job.id, 'worker-2', leaseUntil);
      expect(leased2).toBeNull();

      // Verify first lease is still active
      const found = await repository.findById(job.id);
      expect(found?.workerId).toBe('worker-1');
      expect(found?.status).toBe(JobStatus.RUNNING);
    });
  });

  describe('findLeasableJobs', () => {
    it('should return only unleased PENDING jobs', async () => {
      // Create multiple jobs
      const job1 = await repository.create({
        tenantId: testTenantId,
        payload: { id: 1 },
      });
      const job2 = await repository.create({
        tenantId: testTenantId,
        payload: { id: 2 },
      });

      // Lease one
      const leaseUntil = new Date(Date.now() + 30000);
      await repository.leaseJob(job1.id, 'worker-1', leaseUntil);

      // Find leasable - should only return job2 (job1 is leased)
      const leasable = await repository.findLeasableJobs(10);
      const job2InLeasable = leasable.find(j => j.id === job2.id);
      expect(job2InLeasable).toBeDefined();
      // job1 should not be in leasable list
      const job1InLeasable = leasable.find(j => j.id === job1.id);
      expect(job1InLeasable).toBeUndefined();
    });
  });

  describe('findByIdempotencyKey', () => {
    it('should find job by idempotency key', async () => {
      const idempotencyKey = 'test-key-123';
      const created = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
        idempotencyKey,
      });

      const found = await repository.findByIdempotencyKey(testTenantId, idempotencyKey);
      expect(found).not.toBeNull();
      expect(found?.id).toBe(created.id);
    });

    it('should return null if not found', async () => {
      const found = await repository.findByIdempotencyKey(testTenantId, 'non-existent');
      expect(found).toBeNull();
    });
  });
});

