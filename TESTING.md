# Testing Guide

## Quick Test Workflow

### 1. Start the System

**Terminal 1 - API Server:**
```bash
npm run dev
```

**Terminal 2 - Worker:**
```bash
npm run dev:worker
```

### 2. Open Dashboard

Open http://localhost:3000/dashboard in your browser

### 3. Connect Dashboard

- Enter API URL: `http://localhost:3000`
- Enter API Key: `test-key-123`
- Click "Connect"

### 4. Submit Jobs

#### Option A: Using the Test Script

```bash
chmod +x test-workflow.sh
./test-workflow.sh
```

#### Option B: Manual Testing with curl

**Submit a successful job:**
```bash
curl -X POST http://localhost:3000/api/jobs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: test-key-123" \
  -d '{
    "payload": {"action": "process_file", "filename": "test.txt"},
    "idempotencyKey": "unique-key-1"
  }'
```

**Submit a job that will fail (to test retries):**
```bash
curl -X POST http://localhost:3000/api/jobs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: test-key-123" \
  -d '{
    "payload": {"action": "calculate_statistics", "numbers": [1,2,3], "failureRate": 1.0},
    "maxAttempts": 2
  }'
```

**Submit multiple jobs:**
```bash
for i in {1..5}; do
  curl -X POST http://localhost:3000/api/jobs \
    -H "Content-Type: application/json" \
    -H "X-API-Key: test-key-123" \
    -d "{\"payload\": {\"action\": \"job_$i\", \"number\": $i}}"
  echo ""
done
```

### 5. Watch the Dashboard

The dashboard auto-refreshes every 2 seconds. You should see:

- **Pending**: Jobs waiting to be processed
- **Running**: Jobs currently being processed
- **Completed**: Successfully processed jobs
- **Failed**: Jobs that failed (will retry)
- **DLQ**: Jobs that exceeded max attempts

### 6. Check Job Status

Get status of a specific job:
```bash
curl http://localhost:3000/api/jobs/JOB_ID \
  -H "X-API-Key: test-key-123"
```

### 7. View Metrics

```bash
curl http://localhost:3000/api/metrics \
  -H "X-API-Key: test-key-123"
```

## Test Scenarios

### Scenario 1: Successful Job Processing

1. Submit a job with `"failureRate": 0` (or no failureRate) in payload
2. Worker picks it up within 2 seconds
3. Job status changes: PENDING → RUNNING → COMPLETED
4. Dashboard shows job in "Completed" section

**Example:**
```bash
curl -X POST http://localhost:3000/api/jobs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: test-key-123" \
  -d '{
    "payload": {"action": "calculate_statistics", "numbers": [10,20,30,40,50], "failureRate": 0}
  }'
```

### Scenario 2: Job Retry

1. Submit a job with `"failureRate": 0.7` (70% failure chance) and `"maxAttempts": 3`
2. Job may fail on first attempt (70% probability)
3. Status: PENDING → RUNNING → FAILED → PENDING (retry)
4. After 3 attempts, moves to DLQ if still failing

**Example:**
```bash
curl -X POST http://localhost:3000/api/jobs \
  -H "Content-Type: application/json" \
  -H "X-API-Key: test-key-123" \
  -d '{
    "payload": {"action": "calculate_statistics", "numbers": [10,20,30], "failureRate": 0.7},
    "maxAttempts": 3
  }'
```

### Scenario 3: Idempotency

1. Submit job with idempotency key: `"idempotencyKey": "test-123"`
2. Submit same job again with same key
3. Second submission returns the same job ID (no duplicate created)

### Scenario 4: Rate Limiting

1. Submit 11 jobs rapidly (limit is 10 per minute)
2. 11th job should fail with "Rate limit exceeded" error

### Scenario 5: Concurrency Limit

1. Create 5 jobs and manually set them to RUNNING status
2. Try to submit 6th job
3. Should fail with "Concurrency limit exceeded" error

## Monitoring

### View Logs

**API Server logs:**
- Shows request/response logs
- Job submission events
- Error messages

**Worker logs:**
- Shows job leasing
- Processing status
- Retry attempts
- DLQ moves

### Database Inspection

```bash
# View all jobs
sqlite3 dev.db "SELECT id, status, attempts, maxAttempts FROM Job ORDER BY createdAt DESC LIMIT 10;"

# View DLQ jobs
sqlite3 dev.db "SELECT id, status, errorMessage, attempts FROM Job WHERE status = 'DLQ';"

# View tenants
sqlite3 dev.db "SELECT id, apiKey, name FROM Tenant;"
```

### Prisma Studio (GUI)

```bash
npm run db:studio
```

Opens http://localhost:5555 - visual database browser

## Expected Behavior

1. **Job Submission**: Instant response with job ID
2. **Processing**: Jobs picked up within 2-4 seconds
3. **Success**: Jobs complete in ~100-500ms (simulated)
4. **Failure**: Jobs retry automatically up to maxAttempts
5. **DLQ**: Failed jobs moved to DLQ after max attempts
6. **Dashboard**: Updates every 2 seconds automatically

## Troubleshooting

**No jobs showing:**
- Check worker is running
- Check API key is correct
- Verify jobs were created (check database)

**Jobs stuck in PENDING:**
- Worker may not be running
- Check worker logs for errors

**Dashboard not updating:**
- Check browser console for errors
- Verify API key is correct
- Check network tab for failed requests

