/**
 * Environment configuration
 * Centralized env var access with defaults
 */

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  databaseUrl: process.env.DATABASE_URL || 'file:./dev.db',
  workerPollIntervalMs: parseInt(process.env.WORKER_POLL_INTERVAL_MS || '2000', 10),
  workerLeaseDurationMs: parseInt(process.env.WORKER_LEASE_DURATION_MS || '30000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
};

