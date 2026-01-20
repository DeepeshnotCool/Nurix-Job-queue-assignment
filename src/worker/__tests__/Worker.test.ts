/**
 * Worker tests
 * Verifies job processing, retry logic, and DLQ handling
 */

import { Worker } from '../Worker';
import { JobRepository } from '../../infrastructure/persistence/JobRepository';
import { JobProcessor } from '../JobProcessor';
import { Logger } from '../../infrastructure/logging/Logger';
import { JobStatus } from '../../domain/enums/JobStatus';
import { prisma } from '../../infrastructure/persistence/prisma';

class MockJobProcessor implements JobProcessor {
  private shouldFail = false;
  private failCount = 0;
  private maxFailures = 0;

  setShouldFail(shouldFail: boolean): void {
    this.shouldFail = shouldFail;
    this.failCount = 0;
  }

  setMaxFailures(maxFailures: number): void {
    this.maxFailures = maxFailures;
    this.failCount = 0;
  }

  async process(job: { id: string; payload: Record<string, unknown> }): Promise<Record<string, unknown>> {
    if (this.shouldFail) {
      if (this.failCount < this.maxFailures) {
        this.failCount++;
        throw new Error('Simulated failure');
      }
      // After max failures, succeed
    }
    return { processed: true, jobId: job.id };
  }
}

describe('Worker', () => {
  let worker: Worker;
  let repository: JobRepository;
  let processor: MockJobProcessor;
  let logger: Logger;
  let testTenantId: string;

  beforeAll(async () => {
    repository = new JobRepository();
    processor = new MockJobProcessor();
    logger = new Logger('test-worker');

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
    processor.setShouldFail(false);
    processor.setMaxFailures(0);

    worker = new Worker('test-worker', repository, processor, logger, 100, 5000);
  });

  afterEach(() => {
    worker.stop();
  });

  describe('job processing', () => {
    it('should process a job successfully', async () => {
      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      // Manually trigger processing (simulating poll)
      await (worker as any).processJob(job);

      const updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.COMPLETED);
      expect(updated?.result).toEqual({ processed: true, jobId: job.id });
    });

    it('should retry failed jobs', async () => {
      processor.setShouldFail(true);
      processor.setMaxFailures(10); // Always fail

      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
        maxAttempts: 3,
      });

      // First attempt - fails
      await (worker as any).processJob(job);
      let updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.PENDING);
      expect(updated?.attempts).toBe(1);

      // Second attempt - fails
      await (worker as any).processJob(updated!);
      updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.PENDING);
      expect(updated?.attempts).toBe(2);

      // Third attempt - succeeds (processor now succeeds)
      processor.setShouldFail(false);
      await (worker as any).processJob(updated!);
      updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.COMPLETED);
      expect(updated?.attempts).toBe(3);
    });

    it('should move job to DLQ after max attempts', async () => {
      processor.setShouldFail(true);
      processor.setMaxFailures(10); // Always fail

      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
        maxAttempts: 2,
      });

      // First attempt - fails
      await (worker as any).processJob(job);
      let updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.PENDING);
      expect(updated?.attempts).toBe(1);

      // Second attempt - fails, moves to DLQ
      await (worker as any).processJob(updated!);
      updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.DLQ);
      expect(updated?.attempts).toBe(2);
      expect(updated?.errorMessage).toBe('Simulated failure');
      expect(updated?.failedAt).toBeDefined();
    });
  });

  describe('leasing', () => {
    it('should atomically lease jobs', async () => {
      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      // Process job
      await (worker as any).processJob(job);

      const updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.COMPLETED);
      expect(updated?.workerId).toBeUndefined(); // Cleared after completion
    });

    it('should not process already leased jobs', async () => {
      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
      });

      // Lease with different worker
      const leaseUntil = new Date(Date.now() + 10000);
      await repository.leaseJob(job.id, 'other-worker', leaseUntil);

      // Try to process - should fail silently (already leased)
      await (worker as any).processJob(job);

      const updated = await repository.findById(job.id);
      expect(updated?.workerId).toBe('other-worker'); // Still leased by other worker
    });
  });

  describe('DLQ cleanup', () => {
    it('should move stale failed jobs to DLQ', async () => {
      // Create a failed job that wasn't properly moved to DLQ
      const job = await repository.create({
        tenantId: testTenantId,
        payload: { action: 'test' },
        maxAttempts: 2,
      });

      // Manually set to FAILED with max attempts (simulating edge case)
      await repository.update(job.id, {
        status: JobStatus.FAILED,
        attempts: 2,
        errorMessage: 'Test error',
      });

      // Run DLQ cleanup
      await (worker as any).moveFailedJobsToDLQ();

      const updated = await repository.findById(job.id);
      expect(updated?.status).toBe(JobStatus.DLQ);
    });
  });
});

