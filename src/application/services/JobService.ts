/**
 * JobService - Application service layer
 * Contains business logic for job operations
 * Thin wrapper around repository with quota enforcement and idempotency handling
 */

import { IJobRepository } from '../interfaces/IJobRepository';
import { Job, CreateJobInput } from '../../domain/entities/Job';

export interface SubmitJobRequest {
  tenantId: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
  maxAttempts?: number;
}

export interface JobQuotaService {
  /**
   * Check if tenant can submit more jobs (rate limit)
   * @returns true if under limit, false if exceeded
   */
  canSubmitJob(tenantId: string): Promise<boolean>;

  /**
   * Check if tenant has available concurrency slots
   * @returns true if under concurrent job limit, false if exceeded
   */
  hasConcurrencySlot(tenantId: string): Promise<boolean>;
}

export class JobService {
  constructor(
    private readonly jobRepository: IJobRepository,
    private readonly quotaService: JobQuotaService
  ) {}

  /**
   * Submit a new job
   * Enforces idempotency and quotas
   */
  async submitJob(request: SubmitJobRequest): Promise<Job> {
    // Check idempotency first
    if (request.idempotencyKey) {
      const existing = await this.jobRepository.findByIdempotencyKey(
        request.tenantId,
        request.idempotencyKey
      );
      if (existing) {
        return existing;
      }
    }

    // Check rate limit (submissions per minute)
    const canSubmit = await this.quotaService.canSubmitJob(request.tenantId);
    if (!canSubmit) {
      throw new Error('Rate limit exceeded: Maximum 10 job submissions per minute');
    }

    // Check concurrency limit (running jobs)
    const hasSlot = await this.quotaService.hasConcurrencySlot(request.tenantId);
    if (!hasSlot) {
      throw new Error('Concurrency limit exceeded: Maximum 5 concurrent jobs per tenant');
    }

    // Create job
    const createInput: CreateJobInput = {
      tenantId: request.tenantId,
      payload: request.payload,
      idempotencyKey: request.idempotencyKey,
      maxAttempts: request.maxAttempts ?? 3,
    };

    return this.jobRepository.create(createInput);
  }

  /**
   * Get job status by ID
   */
  async getJobStatus(jobId: string): Promise<Job | null> {
    return this.jobRepository.findById(jobId);
  }
}

