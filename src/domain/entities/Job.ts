/**
 * Job domain entity
 * Core business entity representing a job in the queue
 */

import { JobStatus } from '../enums/JobStatus';

export interface Job {
  id: string;
  tenantId: string;
  status: JobStatus;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
  leaseUntil?: Date;
  workerId?: string;
  attempts: number;
  maxAttempts: number;
  errorMessage?: string;
  result?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  failedAt?: Date;
}

/**
 * Job creation input (without generated fields)
 */
export interface CreateJobInput {
  tenantId: string;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
  maxAttempts?: number;
}

/**
 * Job update input (partial)
 */
export interface UpdateJobInput {
  status?: JobStatus;
  leaseUntil?: Date;
  workerId?: string;
  attempts?: number;
  errorMessage?: string;
  result?: Record<string, unknown>;
  completedAt?: Date;
  failedAt?: Date;
}

