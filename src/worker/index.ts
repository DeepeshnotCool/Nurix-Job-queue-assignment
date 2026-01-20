/**
 * Worker process entry point
 * Separate process from API server
 */

import { JobRepository } from '../infrastructure/persistence/JobRepository';
import { Worker } from './Worker';
import { RealJobProcessor } from './RealJobProcessor';
import { Logger } from '../infrastructure/logging/Logger';
import { config } from '../infrastructure/config/env';

// Generate unique worker ID
const workerId = `worker-${process.pid}-${Date.now()}`;

// Initialize dependencies
const jobRepository = new JobRepository();
// Using RealJobProcessor for meaningful work demonstration
// Supports: process_data, validate_email, generate_report, transform_data,
//           calculate_statistics, simulate_api_call, process_file, send_notification
const jobProcessor = new RealJobProcessor();
const logger = new Logger(workerId);

// Create worker
const worker = new Worker(
  workerId,
  jobRepository,
  jobProcessor,
  logger,
  config.workerPollIntervalMs,
  config.workerLeaseDurationMs
);

// Handle graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  worker.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  worker.stop();
  process.exit(0);
});

// Start the worker
worker.start();

logger.info('Worker process started', {
  workerId,
  pollInterval: config.workerPollIntervalMs,
  leaseDuration: config.workerLeaseDurationMs,
});
