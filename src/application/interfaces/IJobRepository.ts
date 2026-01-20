/**
 * Job repository interface
 * Defines persistence contract for job operations
 * Implementation lives in infrastructure layer
 */

import { Job, CreateJobInput, UpdateJobInput } from '../../domain/entities/Job';
import { JobStatus } from '../../domain/enums/JobStatus';

export interface IJobRepository {
  /**
   * Create a new job
   * @throws Error if idempotency key already exists for tenant
   */
  create(input: CreateJobInput): Promise<Job>;

  /**
   * Find job by ID
   */
  findById(id: string): Promise<Job | null>;

  /**
   * Find job by idempotency key and tenant
   */
  findByIdempotencyKey(tenantId: string, idempotencyKey: string): Promise<Job | null>;

  /**
   * Update job by ID
   */
  update(id: string, input: UpdateJobInput): Promise<Job>;

  /**
   * Find jobs available for leasing (PENDING status, lease expired or null)
   * @param limit Maximum number of jobs to return
   */
  findLeasableJobs(limit: number): Promise<Job[]>;

  /**
   * Atomically lease a job (set status to RUNNING, set leaseUntil, workerId)
   * Only succeeds if job is still PENDING and lease is expired/null
   */
  leaseJob(jobId: string, workerId: string, leaseUntil: Date): Promise<Job | null>;

  /**
   * Find jobs by tenant and status
   */
  findByTenantAndStatus(tenantId: string, status: JobStatus, limit?: number): Promise<Job[]>;

  /**
   * Count jobs by tenant and status
   */
  countByTenantAndStatus(tenantId: string, status: JobStatus): Promise<number>;

  /**
   * Find jobs that exceeded max attempts (for DLQ)
   */
  findFailedJobs(maxAttempts: number): Promise<Job[]>;
}

