#!/bin/bash

# Complete workflow test script
# Tests job submission, processing, and dashboard display

API_URL="http://localhost:3000"
API_KEY="test-key-123"

echo "🧪 Testing Job Queue Workflow"
echo "================================"
echo ""

# 1. Check health
echo "1️⃣  Health Check..."
curl -s "$API_URL/health" | python3 -m json.tool
echo ""

# 2. Check current metrics
echo "2️⃣  Current Metrics..."
curl -s "$API_URL/api/metrics" -H "X-API-Key: $API_KEY" | python3 -m json.tool
echo ""

# 3. Submit a successful job
echo "3️⃣  Submitting a successful job..."
JOB1=$(curl -s -X POST "$API_URL/api/jobs" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "payload": {"action": "process_file", "filename": "test.txt", "shouldFail": false},
    "idempotencyKey": "test-job-1"
  }')
echo "$JOB1" | python3 -m json.tool
JOB1_ID=$(echo "$JOB1" | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")
echo "Job ID: $JOB1_ID"
echo ""

# 4. Submit another job
echo "4️⃣  Submitting another job..."
JOB2=$(curl -s -X POST "$API_URL/api/jobs" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "payload": {"action": "send_email", "to": "user@example.com", "shouldFail": false}
  }')
echo "$JOB2" | python3 -m json.tool
JOB2_ID=$(echo "$JOB2" | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")
echo "Job ID: $JOB2_ID"
echo ""

# 5. Submit a job that will fail (for retry testing)
echo "5️⃣  Submitting a job that will fail (to test retries)..."
JOB3=$(curl -s -X POST "$API_URL/api/jobs" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $API_KEY" \
  -d '{
    "payload": {"action": "process_data", "shouldFail": true, "errorType": "Test failure"},
    "maxAttempts": 2
  }')
echo "$JOB3" | python3 -m json.tool
JOB3_ID=$(echo "$JOB3" | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")
echo "Job ID: $JOB3_ID"
echo ""

# 6. Wait for processing
echo "6️⃣  Waiting 5 seconds for worker to process jobs..."
sleep 5
echo ""

# 7. Check job statuses
echo "7️⃣  Checking job statuses..."
echo "Job 1 Status:"
curl -s "$API_URL/api/jobs/$JOB1_ID" -H "X-API-Key: $API_KEY" | python3 -m json.tool
echo ""

echo "Job 2 Status:"
curl -s "$API_URL/api/jobs/$JOB2_ID" -H "X-API-Key: $API_KEY" | python3 -m json.tool
echo ""

echo "Job 3 Status (should fail):"
curl -s "$API_URL/api/jobs/$JOB3_ID" -H "X-API-Key: $API_KEY" | python3 -m json.tool
echo ""

# 8. Final metrics
echo "8️⃣  Final Metrics (check dashboard for updates)..."
curl -s "$API_URL/api/metrics" -H "X-API-Key: $API_KEY" | python3 -m json.tool
echo ""

echo "✅ Test complete!"
echo ""
echo "📊 Check the dashboard at: http://localhost:3000/dashboard"
echo "   - You should see jobs in different states"
echo "   - Job 3 should eventually move to DLQ after max attempts"

