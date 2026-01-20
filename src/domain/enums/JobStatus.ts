/**
 * Job status enumeration
 * Represents the lifecycle states of a job
 */
export enum JobStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  DLQ = 'DLQ', // Dead Letter Queue
}

