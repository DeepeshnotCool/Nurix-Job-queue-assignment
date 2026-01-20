/**
 * Express application entry point
 * Sets up routes, middleware, and starts server
 */

import express from 'express';
import { JobService } from './application/services/JobService';
import { JobRepository } from './infrastructure/persistence/JobRepository';
import { QuotaService } from './infrastructure/quota/QuotaService';
import { JobController } from './presentation/controllers/JobController';
import { createJobRoutes } from './presentation/routes/jobRoutes';
import { createMetricsRoutes } from './presentation/routes/metricsRoutes';
import { createJobListRoutes } from './presentation/routes/jobListRoutes';
import { createDashboardRoutes } from './presentation/routes/dashboardRoutes';
import { errorHandler } from './presentation/middleware/errorHandler';
import { authenticateApiKey } from './presentation/middleware/auth';
import { requestLogger } from './presentation/middleware/requestLogger';
import { config } from './infrastructure/config/env';
import { Logger } from './infrastructure/logging/Logger';

// Initialize dependencies
const jobRepository = new JobRepository();
const quotaService = new QuotaService(jobRepository);
const jobService = new JobService(jobRepository, quotaService);
const jobController = new JobController(jobService);

// Create Express app
const app = express();

// Initialize logger
const logger = new Logger('api-server');

// Middleware
app.use(express.json());
app.use(requestLogger);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/jobs', createJobRoutes(jobController));
app.use('/api/jobs', authenticateApiKey, createJobListRoutes(jobRepository));
app.use('/api/metrics', authenticateApiKey, createMetricsRoutes(jobRepository));
app.use('/dashboard', createDashboardRoutes());

// Error handler (must be last)
app.use(errorHandler);

// Start server
const PORT = config.port;
app.listen(PORT, () => {
  logger.info('Server started', {
    port: PORT,
    nodeEnv: config.nodeEnv,
  });
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`📈 Dashboard: http://localhost:${PORT}/dashboard`);
});

