/**
 * QuotaService - Infrastructure implementation
 * Handles rate limiting and concurrency quotas per tenant
 * Simple in-memory implementation (for prototype)
 */

import { JobQuotaService } from '../../application/services/JobService';
import { IJobRepository } from '../../application/interfaces/IJobRepository';
import { JobStatus } from '../../domain/enums/JobStatus';

interface SubmissionRecord {
  timestamp: number;
}

/**
 * Simple in-memory quota service
 * In production, this would use Redis or similar
 */
export class QuotaService implements JobQuotaService {
  // Rate limit: 10 submissions per minute per tenant
  private readonly RATE_LIMIT_COUNT = 10;
  private readonly RATE_LIMIT_WINDOW_MS = 60 * 1000;

  // Concurrency limit: 5 running jobs per tenant
  private readonly MAX_CONCURRENT_JOBS = 5;

  // In-memory store: tenantId -> submission timestamps
  private submissionHistory: Map<string, SubmissionRecord[]> = new Map();

  constructor(private readonly jobRepository: IJobRepository) {}

  async canSubmitJob(tenantId: string): Promise<boolean> {
    const now = Date.now();
    const windowStart = now - this.RATE_LIMIT_WINDOW_MS;

    // Get or create submission history for tenant
    const history = this.submissionHistory.get(tenantId) || [];

    // Filter to window
    const recentSubmissions = history.filter(
      (record) => record.timestamp > windowStart
    );

    // Clean old entries
    this.submissionHistory.set(tenantId, recentSubmissions);

    // Check limit
    if (recentSubmissions.length >= this.RATE_LIMIT_COUNT) {
      return false;
    }

    // Record this submission
    recentSubmissions.push({ timestamp: now });
    this.submissionHistory.set(tenantId, recentSubmissions);

    return true;
  }

  async hasConcurrencySlot(tenantId: string): Promise<boolean> {
    const runningCount = await this.jobRepository.countByTenantAndStatus(
      tenantId,
      JobStatus.RUNNING
    );

    return runningCount < this.MAX_CONCURRENT_JOBS;
  }
}

