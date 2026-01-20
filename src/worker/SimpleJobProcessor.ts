/**
 * SimpleJobProcessor - Example job processor
 * Simulates work with configurable success/failure
 * In production, this would call actual business logic
 */

import { JobProcessor } from './JobProcessor';
import { Job } from '../domain/entities/Job';

export class SimpleJobProcessor implements JobProcessor {
  /**
   * Process a job
   * Simulates work that may succeed or fail
   */
  async process(job: Job): Promise<Record<string, unknown>> {
    // Simulate work delay (100-500ms)
    const delay = Math.random() * 400 + 100;
    await new Promise((resolve) => setTimeout(resolve, delay));

    // Simulate failure based on payload (for testing)
    const payload = job.payload as { shouldFail?: boolean; errorType?: string };
    
    if (payload.shouldFail) {
      throw new Error(payload.errorType || 'Simulated job failure');
    }

    // Success - return result
    return {
      processed: true,
      jobId: job.id,
      timestamp: new Date().toISOString(),
      message: 'Job processed successfully',
    };
  }
}
