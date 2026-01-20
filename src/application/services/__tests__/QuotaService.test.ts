/**
 * QuotaService tests
 * Verifies rate limiting and concurrency quotas
 */

import { QuotaService } from '../../../infrastructure/quota/QuotaService';
import { JobRepository } from '../../../infrastructure/persistence/JobRepository';
import { JobStatus } from '../../../domain/enums/JobStatus';
import { prisma } from '../../../infrastructure/persistence/prisma';

describe('QuotaService', () => {
  let quotaService: QuotaService;
  let repository: JobRepository;
  let testTenantId: string;

  beforeAll(async () => {
    repository = new JobRepository();
    quotaService = new QuotaService(repository);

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

  describe('canSubmitJob (rate limiting)', () => {
    it('should allow submissions under limit', async () => {
      for (let i = 0; i < 5; i++) {
        const canSubmit = await quotaService.canSubmitJob(testTenantId);
        expect(canSubmit).toBe(true);
      }
    });

    it('should enforce rate limit of 10 per minute', async () => {
      // Create a fresh quota service to avoid state from previous tests
      const freshQuotaService = new QuotaService(repository);
      
      // Submit 10 jobs (should all succeed)
      for (let i = 0; i < 10; i++) {
        const canSubmit = await freshQuotaService.canSubmitJob(testTenantId);
        expect(canSubmit).toBe(true);
      }

      // 11th should fail
      const canSubmit = await freshQuotaService.canSubmitJob(testTenantId);
      expect(canSubmit).toBe(false);
    });
  });

  describe('hasConcurrencySlot', () => {
    it('should allow jobs under concurrency limit', async () => {
      // Create 4 running jobs
      for (let i = 0; i < 4; i++) {
        await repository.create({
          tenantId: testTenantId,
          payload: { id: i },
        });
        const jobs = await repository.findByTenantAndStatus(
          testTenantId,
          JobStatus.PENDING,
          1
        );
        if (jobs.length > 0) {
          await repository.update(jobs[0].id, {
            status: JobStatus.RUNNING,
          });
        }
      }

      const hasSlot = await quotaService.hasConcurrencySlot(testTenantId);
      expect(hasSlot).toBe(true); // 4 < 5
    });

    it('should enforce concurrency limit of 5', async () => {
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

      const hasSlot = await quotaService.hasConcurrencySlot(testTenantId);
      expect(hasSlot).toBe(false); // 5 >= 5
    });
  });
});

