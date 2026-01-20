# Nurix Job Queue System

A production-ready, small-scale distributed job queue & worker system built with Node.js, TypeScript, Express, Prisma, and SQLite. Designed as a take-home assignment demonstrating clean architecture, SOLID principles, and engineering best practices.

## 🏗️ Architecture

### Clean Architecture Layers

```
src/
├── domain/          # Core business entities & enums (Job, JobStatus)
├── application/     # Use cases & business logic (JobService, interfaces)
├── infrastructure/  # External concerns (Prisma, logging, config, quotas)
├── presentation/    # API layer (controllers, routes, middleware)
└── worker/          # Separate worker process (polling, processing, retries)
```

### Key Design Decisions

1. **Express over Fastify**: Simpler, more common, sufficient for this scale. Fastify would offer better performance but adds complexity.
2. **SQLite over PostgreSQL**: Zero setup, file-based, adequate for prototype. PostgreSQL would be better for production scale.
3. **Prisma**: Strong TypeScript support, migrations, type safety. Better DX than TypeORM.
4. **Separate Worker Process**: Isolation, independent scaling, crash resilience. Can run multiple workers for horizontal scaling.

### Leasing Strategy

- **Database-level locking** via `leaseUntil` timestamp
- Workers poll and atomically claim jobs where `leaseUntil < NOW()` or `leaseUntil IS NULL`
- Lease duration: 30s (configurable via `WORKER_LEASE_DURATION_MS`)
- **Safe for multiple concurrent workers** - atomic `updateMany` prevents race conditions
- Expired leases automatically become available for other workers

### Idempotency

- **Unique constraint** at database level: `(tenantId, idempotencyKey)`
- Enforced via Prisma schema, prevents duplicates
- Returns existing job if key already exists (no duplicate creation)
- Critical for preventing duplicate processing in distributed systems

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Clone or navigate to project directory
cd nurix

# Install dependencies
npm install

# Setup environment (optional - defaults work for local dev)
# Create .env file if you need custom settings:
# DATABASE_URL="file:./dev.db"
# PORT=3000
# WORKER_POLL_INTERVAL_MS=2000
# WORKER_LEASE_DURATION_MS=30000

# Generate Prisma client
npm run db:generate

# Run database migrations
npm run db:migrate

# Create a test tenant (required for API access)
npx tsx create-tenant.ts
# Or use the inline command:
# npx tsx -e "import { PrismaClient } from '@prisma/client'; const prisma = new PrismaClient(); prisma.tenant.create({ data: { apiKey: 'test-key-123', name: 'Test Tenant' } }).then(t => { console.log('✅ Tenant created - API Key:', t.apiKey); prisma.\$disconnect(); });"
```

### Running the System

**Terminal 1 - API Server:**
```bash
npm run dev
```
Server runs on http://localhost:3000

**Terminal 2 - Worker Process:**
```bash
npm run dev:worker
```
Worker polls every 2 seconds (configurable)

**Terminal 3 - Dashboard (Optional):**
```bash
# Dashboard is served by API server at /dashboard
# Just open: http://localhost:3000/dashboard
```

### Verify Installation

```bash
# Health check
curl http://localhost:3000/health

# Should return: {"status":"ok","timestamp":"..."}
```

## 📖 Usage Guide

### 1. Access Dashboard

Open http://localhost:3000/dashboard in your browser:
- Enter API URL: `http://localhost:3000`
- Enter API Key: `test-key-123` (or your created tenant's key)
- Click "Connect"
- Dashboard auto-refreshes every 2 seconds

### 2. Submit Jobs

**Via API:**
```bash
curl -X POST http://localhost:3000/api/jobs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: test-key-123" \
  -d '{
    "payload": {"action": "process_file", "filename": "document.pdf"},
    "idempotencyKey": "unique-key-1",
    "maxAttempts": 3
  }'
```

**Response:**
```json
{
  "id": "uuid-here",
  "status": "PENDING",
  "createdAt": "2026-01-19T19:00:00.000Z"
}
```

**Via Test Script:**
```bash
chmod +x test-workflow.sh
./test-workflow.sh
```

### 3. Check Job Status

```bash
curl http://localhost:3000/api/jobs/JOB_ID \
  -H "X-API-Key: test-key-123"
```

### 4. View Metrics

```bash
curl http://localhost:3000/api/metrics \
  -H "X-API-Key: test-key-123"
```

## 📡 API Reference

### Authentication

All API endpoints (except `/health` and `/dashboard`) require authentication via `X-API-Key` header.

### Endpoints

#### `POST /api/jobs`

Submit a new job.

**Headers:**
- `X-API-Key: <your-api-key>` (required)
- `Content-Type: application/json`

**Request Body:**
```json
{
  "payload": {
    "action": "process_file",
    "filename": "document.pdf"
  },
  "idempotencyKey": "unique-key-123",  // optional
  "maxAttempts": 3                      // optional, default: 3
}
```

**Response:** `201 Created`
```json
{
  "id": "uuid",
  "status": "PENDING",
  "createdAt": "2026-01-19T19:00:00.000Z"
}
```

**Error Responses:**
- `401 Unauthorized` - Invalid or missing API key
- `400 Bad Request` - Invalid request body
- `429 Too Many Requests` - Rate limit or concurrency limit exceeded
- `409 Conflict` - Idempotency key already exists

#### `GET /api/jobs/:id`

Get job status and details.

**Headers:**
- `X-API-Key: <your-api-key>` (required)

**Response:** `200 OK`
```json
{
  "id": "uuid",
  "status": "COMPLETED",
  "payload": {...},
  "attempts": 1,
  "maxAttempts": 3,
  "result": {...},
  "createdAt": "2026-01-19T19:00:00.000Z",
  "updatedAt": "2026-01-19T19:00:01.000Z",
  "completedAt": "2026-01-19T19:00:01.000Z"
}
```

**Error Responses:**
- `401 Unauthorized` - Invalid API key
- `404 Not Found` - Job not found

#### `GET /api/jobs/list/:status`

Get list of jobs by status (for dashboard).

**Headers:**
- `X-API-Key: <your-api-key>` (required)

**Query Parameters:**
- `limit` (optional, default: 50) - Maximum number of jobs to return

**Response:** `200 OK`
```json
{
  "jobs": [
    {
      "id": "uuid",
      "status": "PENDING",
      "attempts": 0,
      "maxAttempts": 3,
      "createdAt": "2026-01-19T19:00:00.000Z",
      "updatedAt": "2026-01-19T19:00:00.000Z"
    }
  ],
  "count": 1
}
```

**Valid Status Values:** `PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, `DLQ`

#### `GET /api/metrics`

Get job metrics (counts by status).

**Headers:**
- `X-API-Key: <your-api-key>` (required)

**Response:** `200 OK`
```json
{
  "jobs": {
    "pending": 5,
    "running": 2,
    "completed": 100,
    "failed": 1,
    "dlq": 0,
    "total": 108
  },
  "timestamp": "2026-01-19T19:00:00.000Z",
  "tenantId": "tenant-uuid"
}
```

#### `GET /health`

Health check endpoint (no authentication required).

**Response:** `200 OK`
```json
{
  "status": "ok",
  "timestamp": "2026-01-19T19:00:00.000Z"
}
```

## 🧪 Testing

### Run All Tests

```bash
npm test
```

### Run Specific Test Suites

```bash
npm test -- JobRepository.test.ts
npm test -- JobService.test.ts
npm test -- Worker.test.ts
npm test -- api.integration.test.ts
npm test -- observability.test.ts
npm test -- QuotaService.test.ts
```

### Test Coverage

- **33 tests** across 7 test suites
- **Repository layer**: CRUD, leasing, idempotency, atomic operations
- **Service layer**: Business logic, quotas, idempotency, concurrency limits
- **Worker layer**: Processing, retries, DLQ, lease expiration
- **API layer**: Endpoints, authentication, validation, error handling
- **Observability**: Logging, metrics, request tracking
- **Quota service**: Rate limiting, concurrency limits
- **Integration**: End-to-end API tests, rate limiting enforcement

### Manual Testing

See `TESTING.md` for detailed testing scenarios.

## 🏭 Production Considerations

### Current Limitations (Prototype)

1. **In-memory rate limiting**: Rate limiting counters are stored in memory and lost on restart (jobs themselves persist in database)
2. **SQLite**: Not suitable for high concurrency, single-file bottleneck
3. **No job prioritization**: FIFO only
4. **Simple job processor**: Example implementation only
5. **No job cancellation**: Jobs run to completion or failure

**Note**: Jobs are persisted in the database and survive restarts. Only the rate limiting counters (submission history) are lost on restart.

### Production Improvements

1. **Rate Limiting**: Use Redis with sliding window algorithm
2. **Database**: Migrate to PostgreSQL for better concurrency
3. **Job Prioritization**: Add priority field, weighted queues
4. **Job Cancellation**: Add cancellation endpoint, graceful shutdown
5. **Monitoring**: Add Prometheus metrics, distributed tracing
6. **Dead Letter Queue**: Add manual retry, job inspection UI
7. **Job Scheduling**: Add cron-like scheduling for recurring jobs
8. **Webhooks**: Add webhook notifications for job completion

### Environment Variables

```bash
# Database
DATABASE_URL="file:./dev.db"  # SQLite (dev) or PostgreSQL connection string (prod)

# Server
PORT=3000
NODE_ENV=production

# Worker
WORKER_POLL_INTERVAL_MS=2000      # How often worker polls for jobs
WORKER_LEASE_DURATION_MS=30000    # How long a job lease lasts
```

### Deployment

**Recommended Setup:**
- API Server: 2+ instances behind load balancer
- Workers: 2+ instances (scale based on job volume)
- Database: PostgreSQL (managed service recommended)
- Rate Limiting: Redis cluster
- Monitoring: Prometheus + Grafana
- Logging: Centralized log aggregation (ELK, Datadog, etc.)

## 📊 Design Trade-offs

### 1. SQLite vs PostgreSQL

**Chosen: SQLite**
- ✅ Zero setup, perfect for prototype
- ✅ File-based, easy to backup
- ❌ Limited concurrency (single writer)
- ❌ No distributed support

**Production: PostgreSQL**
- Better concurrency, ACID guarantees, replication

### 2. In-Memory vs Redis Rate Limiting

**Chosen: In-Memory**
- ✅ Simple, no external dependencies
- ✅ Fast (no network calls)
- ❌ Lost on restart
- ❌ Not distributed (each server has own counter)

**Production: Redis**
- Distributed, persistent, supports complex rate limiting algorithms

### 3. Polling vs WebSockets

**Chosen: Polling (Dashboard)**
- ✅ Simple, works everywhere
- ✅ No connection management
- ❌ Higher latency (2s)
- ❌ More server load

**Production: WebSockets**
- Real-time updates, lower latency, better UX

### 4. Atomic Leasing via SQL

**Chosen: Database-level atomic operations**
- ✅ No external locking service needed
- ✅ Works with SQLite
- ✅ Prevents race conditions
- ❌ Database becomes bottleneck at high scale

**Alternative: Distributed Lock (Redis)**
- Better for high-scale, but adds dependency

### 5. Separate Worker Process

**Chosen: Separate process**
- ✅ Isolation (worker crash doesn't affect API)
- ✅ Independent scaling
- ✅ Can run multiple workers
- ❌ More complex deployment

**Alternative: In-process workers**
- Simpler deployment, but API and workers share resources

## 🚀 Scaling Strategy

### Horizontal Scaling

**API Servers:**
- Stateless design allows multiple instances
- Load balancer distributes requests
- Shared database for job storage

**Workers:**
- Run multiple worker processes/instances
- Each polls independently
- Atomic leasing prevents duplicate processing
- Scale based on job volume

### Auto-Scaling Workers (Conceptual)

**How It Would Work:**

1. **Metrics Collection:**
   - Monitor queue depth (PENDING jobs count)
   - Track worker utilization (jobs processed per minute)
   - Measure average job processing time
   - Monitor worker health (heartbeat, error rates)

2. **Scaling Decisions:**
   - **Scale Up**: When queue depth > threshold (e.g., 100 jobs) AND worker utilization > 80%
   - **Scale Down**: When queue depth < threshold (e.g., 10 jobs) AND worker utilization < 30% for sustained period
   - **Scale Out**: Add workers when queue depth grows faster than current workers can process
   - **Scale In**: Remove workers when queue is consistently empty

3. **Implementation Approach:**
   ```
   ┌─────────────────────────────────────────┐
   │   Auto-Scaler Service                    │
   │   - Polls metrics every 10s              │
   │   - Calculates desired worker count       │
   │   - Triggers scaling actions             │
   └──────────────┬──────────────────────────┘
                  │
        ┌─────────┴─────────┐
        │                    │
   ┌────▼────┐         ┌────▼────┐
   │ Worker 1│         │ Worker 2│
   │         │         │         │
   └─────────┘         └─────────┘
   ```

4. **Scaling Triggers:**
   - **Queue Depth**: `PENDING jobs > (current_workers * jobs_per_worker_capacity)`
   - **Processing Lag**: `avg_job_age > SLA_threshold`
   - **Worker Health**: Worker fails health check or crashes
   - **Time-based**: Scale down during low-traffic hours

5. **Scaling Mechanisms:**
   - **Kubernetes**: Use HorizontalPodAutoscaler (HPA) with custom metrics
   - **Docker Swarm**: Scale service replicas based on queue metrics
   - **Cloud Functions**: Trigger new worker instances via queue depth
   - **Manual Script**: Simple bash script that monitors and scales workers

6. **Example Auto-Scaling Logic:**
   ```typescript
   // Pseudo-code for auto-scaler
   async function autoScale() {
     const queueDepth = await getPendingJobCount();
     const activeWorkers = await getActiveWorkerCount();
     const avgProcessingTime = await getAvgProcessingTime();
     
     const jobsPerWorker = 10; // Each worker can handle ~10 concurrent jobs
     const desiredWorkers = Math.ceil(queueDepth / jobsPerWorker);
     
     if (desiredWorkers > activeWorkers) {
       // Scale up
       await scaleWorkers(desiredWorkers - activeWorkers);
     } else if (desiredWorkers < activeWorkers && queueDepth < 5) {
       // Scale down (only if queue is nearly empty)
       await scaleWorkers(desiredWorkers - activeWorkers);
     }
   }
   ```

7. **Considerations:**
   - **Warm-up Time**: New workers need time to start and connect
   - **Cooldown Period**: Prevent rapid scale up/down oscillations
   - **Minimum Workers**: Always keep at least 1 worker running
   - **Maximum Workers**: Cap to prevent resource exhaustion
   - **Cost Optimization**: Balance between queue depth and worker costs

### Database Scaling

**Current (SQLite):**
- Single file, limited to one server
- Not suitable for production scale

**Production (PostgreSQL):**
- Read replicas for metrics/queries
- Connection pooling (PgBouncer)
- Partitioning for large job tables
- Indexes on: `(status, leaseUntil)`, `(tenantId, status)`

### Rate Limiting Scaling

**Current (In-Memory):**
- Per-server counters
- Inconsistent across instances

**Production (Redis):**
- Centralized counter
- Sliding window algorithm
- Distributed rate limiting

### Monitoring & Observability

**Current:**
- Structured JSON logs
- Simple metrics endpoint
- Job IDs in logs

**Production:**
- Prometheus metrics (job counts, processing times, error rates)
- Distributed tracing (OpenTelemetry)
- Alerting (PagerDuty, Opsgenie)
- Dashboard (Grafana)

## 🔒 Security Considerations

### Current Implementation

- ✅ API key authentication per tenant
- ✅ Input validation (Zod schemas)
- ✅ SQL injection protection (Prisma parameterized queries)
- ✅ Error messages don't leak sensitive data

### Production Enhancements

- Add rate limiting per IP (DDoS protection)
- Add request size limits
- Add CORS configuration
- Add API key rotation mechanism
- Add audit logging
- Add tenant isolation verification
- Consider OAuth2/JWT for authentication

## 📁 Project Structure

```
nurix/
├── src/
│   ├── domain/              # Business entities & enums
│   │   ├── entities/
│   │   └── enums/
│   ├── application/         # Business logic
│   │   ├── services/
│   │   └── interfaces/
│   ├── infrastructure/      # External concerns
│   │   ├── persistence/     # Prisma repositories
│   │   ├── quota/           # Rate limiting
│   │   ├── logging/         # Structured logging
│   │   └── config/          # Environment config
│   ├── presentation/        # API layer
│   │   ├── controllers/
│   │   ├── routes/
│   │   └── middleware/
│   └── worker/              # Worker process
│       └── __tests__/
├── dashboard/               # Dashboard UI
├── prisma/                  # Database schema & migrations
├── dist/                    # Compiled JavaScript
├── .env                     # Environment variables
├── package.json
├── tsconfig.json
└── README.md
```

## 🛠️ Development

### Build

```bash
npm run build
```

### Database Management

```bash
# Generate Prisma client
npm run db:generate

# Create migration
npm run db:migrate

# Open Prisma Studio (GUI)
npm run db:studio
```

### Code Quality

```bash
# Type checking
npm run build

# Linting (if configured)
npx eslint src/
```

## 🐛 Troubleshooting

### Jobs Not Processing

1. **Check worker is running**: `npm run dev:worker`
2. **Check worker logs**: Look for errors in worker terminal
3. **Check job status**: Use dashboard or API to verify job exists
4. **Check database**: `sqlite3 dev.db "SELECT * FROM Job WHERE status = 'PENDING';"`

### API Returns 401

1. **Verify tenant exists**: `sqlite3 dev.db "SELECT * FROM Tenant;"`
2. **Check API key**: Must match exactly (case-sensitive)
3. **Create tenant via Prisma**: Use Prisma Studio or Prisma Client

### Dashboard Not Updating

1. **Hard refresh**: Cmd+Shift+R (Mac) or Ctrl+Shift+R (Windows)
2. **Check browser console**: F12 for JavaScript errors
3. **Verify API key**: Must match tenant in database
4. **Check network tab**: Verify API calls are succeeding

### Database Issues

1. **Reset database**: `rm dev.db dev.db-journal && npm run db:migrate`
2. **Check migrations**: `ls prisma/migrations/`
3. **Regenerate Prisma client**: `npm run db:generate`

## 📚 Additional Documentation

- `TESTING.md` - Comprehensive testing guide
- `test-workflow.sh` - Automated test script
- `create-tenant.ts` - Tenant creation utility

## 🎯 Features Implemented

✅ **Job API**
- Submit job with JSON payload
- Optional idempotency key
- Get job status

✅ **Persistence**
- **Jobs survive restart** - All jobs are stored in SQLite database and persist across server/worker restarts
- **Rate limiting counters reset** - Rate limiting uses in-memory counters that reset on restart (jobs themselves are unaffected)
- SQLite database with Prisma ORM

✅ **Worker**
- Polls for jobs (configurable interval)
- Atomic leasing (safe for multiple workers)
- Automatic retry with max attempts
- Dead Letter Queue (DLQ) for failed jobs
- Crash-safe (leases expire, jobs retry)

✅ **Rate Limits & Quotas**
- Max 5 concurrent jobs per tenant
- Max 10 job submissions per minute per tenant

✅ **Dashboard**
- Real-time job monitoring
- Shows pending/running/completed/failed jobs
- Shows DLQ
- Auto-refresh (polling-based)

✅ **Observability**
- Structured JSON logs for major events
- Simple metrics endpoint
- Job IDs in logs for traceability

## 📝 License

ISC

## 👤 Author

Built as a take-home assignment demonstrating:
- Clean Architecture & SOLID principles
- TypeScript best practices
- Production-minded code quality
- Distributed systems concepts
- Engineering judgment
