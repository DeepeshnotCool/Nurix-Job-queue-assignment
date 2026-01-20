/**
 * JobProcessor - Processes individual jobs
 * Abstract interface for job execution logic
 */

import { Job } from '../domain/entities/Job';

export interface JobProcessor {
  /**
   * Process a job
   * @returns Result object on success
   * @throws Error on failure (will trigger retry)
   */
  process(job: Job): Promise<Record<string, unknown>>;
}
