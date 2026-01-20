/**
 * Worker - Main worker process
 * Polls for jobs, leases them, processes, and handles retries/DLQ
 */

import { IJobRepository } from '../application/interfaces/IJobRepository';
import { JobProcessor } from './JobProcessor';
import { JobStatus } from '../domain/enums/JobStatus';
import { Logger } from '../infrastructure/logging/Logger';
import { config } from '../infrastructure/config/env';

export class Worker {
  private isRunning = false;
  private pollInterval?: NodeJS.Timeout;

  constructor(
    private readonly workerId: string,
    private readonly jobRepository: IJobRepository,
    private readonly jobProcessor: JobProcessor,
    private readonly logger: Logger,
    private readonly pollIntervalMs: number = config.workerPollIntervalMs,
    private readonly leaseDurationMs: number = config.workerLeaseDurationMs
  ) {}

  /**
   * Start the worker
   */
  start(): void {
    if (this.isRunning) {
      this.logger.warn('Worker already running');
      return;
    }

    this.isRunning = true;
    this.logger.info('Worker started', { workerId: this.workerId });

    // Start polling
    this.poll();
  }

  /**
   * Stop the worker
   */
  stop(): void {
    this.isRunning = false;
    if (this.pollInterval) {
      clearTimeout(this.pollInterval);
    }
    this.logger.info('Worker stopped');
  }

  /**
   * Poll for jobs and process them
   */
  private async poll(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    try {
      // Find leasable jobs (PENDING, lease expired or null)
      const leasableJobs = await this.jobRepository.findLeasableJobs(5);

      if (leasableJobs.length > 0) {
        this.logger.info(`Found ${leasableJobs.length} leasable jobs`);
      }

      // Process jobs concurrently (up to 5)
      const processingPromises = leasableJobs.map((job) =>
        this.processJob(job).catch((error) => {
          this.logger.error(`Failed to process job ${job.id}`, error, {
            jobId: job.id,
          });
        })
      );

      await Promise.all(processingPromises);

      // Check for failed jobs that need DLQ
      await this.moveFailedJobsToDLQ();
    } catch (error) {
      this.logger.error('Error in poll cycle', error as Error);
    }

    // Schedule next poll
    this.pollInterval = setTimeout(() => {
      this.poll();
    }, this.pollIntervalMs);
  }

  /**
   * Process a single job
   */
  private async processJob(job: { id: string }): Promise<void> {
    const leaseUntil = new Date(Date.now() + this.leaseDurationMs);

    // Atomically lease the job
    const leasedJob = await this.jobRepository.leaseJob(
      job.id,
      this.workerId,
      leaseUntil
    );

    if (!leasedJob) {
      // Job was already leased by another worker
      return;
    }

    this.logger.info('Leased job', {
      jobId: leasedJob.id,
      tenantId: leasedJob.tenantId,
    });

    try {
      // Process the job
      const result = await this.jobProcessor.process(leasedJob);

      // Mark as completed (increment attempts to reflect this successful attempt)
      await this.jobRepository.update(leasedJob.id, {
        status: JobStatus.COMPLETED,
        result,
        completedAt: new Date(),
        attempts: leasedJob.attempts + 1,
        leaseUntil: undefined,
        workerId: undefined,
      });

      this.logger.info('Job completed successfully', {
        jobId: leasedJob.id,
        attempts: leasedJob.attempts + 1,
      });
    } catch (error) {
      // Job failed - handle retry logic
      await this.handleJobFailure(leasedJob, error as Error);
    }
  }

  /**
   * Handle job failure - increment attempts and retry or move to DLQ
   */
  private async handleJobFailure(job: { id: string; attempts: number; maxAttempts: number }, error: Error): Promise<void> {
    const newAttempts = job.attempts + 1;

    this.logger.warn('Job failed', {
      jobId: job.id,
      attempts: newAttempts,
      maxAttempts: job.maxAttempts,
      error: error.message,
    });

    if (newAttempts >= job.maxAttempts) {
      // Max attempts reached - first mark as FAILED, then move to DLQ
      // This ensures we have a FAILED status in the lifecycle
      await this.jobRepository.update(job.id, {
        status: JobStatus.FAILED, // First mark as FAILED
        attempts: newAttempts,
        errorMessage: error.message,
        failedAt: new Date(),
        leaseUntil: undefined,
        workerId: undefined,
      });

      // Then immediately move to DLQ
      await this.jobRepository.update(job.id, {
        status: JobStatus.DLQ,
      });

      this.logger.error('Job moved to DLQ after max attempts', error, {
        jobId: job.id,
        attempts: newAttempts,
      });
    } else {
      // Retry - mark as FAILED first, then reset to PENDING for retry
      await this.jobRepository.update(job.id, {
        status: JobStatus.FAILED, // Mark as FAILED before retry
        attempts: newAttempts,
        errorMessage: error.message,
        failedAt: new Date(),
        leaseUntil: undefined,
        workerId: undefined,
      });

      // Then reset to PENDING for retry
      await this.jobRepository.update(job.id, {
        status: JobStatus.PENDING,
        failedAt: undefined, // Clear failedAt when retrying
      });

      this.logger.info('Job queued for retry', {
        jobId: job.id,
        attempts: newAttempts,
        maxAttempts: job.maxAttempts,
      });
    }
  }

  /**
   * Move failed jobs to DLQ (jobs that exceeded max attempts but weren't updated)
   * This handles edge cases where worker crashed mid-processing
   */
  private async moveFailedJobsToDLQ(): Promise<void> {
    // Find jobs with FAILED status that have attempts >= 1 (to catch all failed jobs)
    // Then check if they exceeded their own maxAttempts
    const failedJobs = await this.jobRepository.findFailedJobs(1);

    for (const job of failedJobs) {
      if (job.attempts >= job.maxAttempts && job.status !== JobStatus.DLQ) {
        await this.jobRepository.update(job.id, {
          status: JobStatus.DLQ,
          failedAt: job.failedAt || new Date(),
        });

        this.logger.warn('Moved stale failed job to DLQ', {
          jobId: job.id,
          attempts: job.attempts,
        });
      }
    }
  }
}

