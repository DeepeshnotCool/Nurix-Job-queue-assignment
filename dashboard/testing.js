/**
 * Testing & Monitoring Dashboard - Single Page View
 * All important information visible at once
 */

let apiUrl = 'http://localhost:3000';
let apiKey = '';
let refreshInterval = null;
let activityLog = [];

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  const savedUrl = localStorage.getItem('dashboard_apiUrl');
  const savedKey = localStorage.getItem('dashboard_apiKey');
  
  if (savedUrl) {
    document.getElementById('apiUrl').value = savedUrl;
    apiUrl = savedUrl;
  }
  if (savedKey) {
    document.getElementById('apiKey').value = savedKey;
    apiKey = savedKey;
  }

  // Auto-connect if API key exists
  if (apiKey) {
    connect();
  }
});

function connect() {
  apiUrl = document.getElementById('apiUrl').value.trim();
  apiKey = document.getElementById('apiKey').value.trim();

  if (!apiUrl || !apiKey) {
    showToast('Please provide API URL and Key', 'error');
    return;
  }

  localStorage.setItem('dashboard_apiUrl', apiUrl);
  localStorage.setItem('dashboard_apiKey', apiKey);

  updateConnectionStatus(true);
  addActivity('info', 'Connected to API');
  showToast('Connected!', 'success');
  
  refreshAll();
  startAutoRefresh();
}

function updateConnectionStatus(connected) {
  const indicator = document.getElementById('connIndicator');
  const status = document.getElementById('connStatus');
  
  if (connected) {
    indicator.className = 'status-indicator connected';
    status.textContent = 'Connected';
    status.style.color = '#89d185';
  } else {
    indicator.className = 'status-indicator disconnected';
    status.textContent = 'Disconnected';
    status.style.color = '#f48771';
  }
}

function startAutoRefresh() {
  stopAutoRefresh();
  refreshInterval = setInterval(() => {
    refreshMetrics();
    refreshRecentJobs();
  }, 3000); // Refresh every 3 seconds
}

function stopAutoRefresh() {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }
}

function refreshAll() {
  refreshMetrics();
  refreshRecentJobs();
}

async function refreshMetrics() {
  if (!apiKey) return;

  try {
    const response = await fetch(`${apiUrl}/api/metrics`, {
      headers: { 'X-API-Key': apiKey },
    });

    if (!response.ok) {
      if (response.status === 401) {
        updateConnectionStatus(false);
        stopAutoRefresh();
      }
      return;
    }

    const data = await response.json();
    updateStatusGrid(data.jobs);
    updateConnectionStatus(true);
  } catch (error) {
    console.error('Metrics error:', error);
    updateConnectionStatus(false);
  }
}

function updateStatusGrid(jobs) {
  const grid = document.getElementById('statusGrid');
  grid.innerHTML = `
    <div class="status-card pending">
      <h3>Pending</h3>
      <div class="value">${jobs.pending || 0}</div>
    </div>
    <div class="status-card running">
      <h3>Running</h3>
      <div class="value">${jobs.running || 0}</div>
    </div>
    <div class="status-card completed">
      <h3>Completed</h3>
      <div class="value">${jobs.completed || 0}</div>
    </div>
    <div class="status-card failed">
      <h3>Failed</h3>
      <div class="value">${jobs.failed || 0}</div>
    </div>
    <div class="status-card dlq">
      <h3>DLQ</h3>
      <div class="value">${jobs.dlq || 0}</div>
    </div>
  `;
}

async function refreshRecentJobs() {
  if (!apiKey) return;

  try {
    const statuses = ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'DLQ'];
    const allJobs = [];

    for (const status of statuses) {
      try {
        const response = await fetch(`${apiUrl}/api/jobs/list/${status}?limit=5`, {
          headers: { 'X-API-Key': apiKey },
        });
        if (response.ok) {
          const data = await response.json();
          allJobs.push(...data.jobs);
        }
      } catch (err) {
        console.error(`Failed to fetch ${status} jobs:`, err);
      }
    }

    allJobs.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    const recent = allJobs.slice(0, 10);

    renderRecentJobs(recent);
  } catch (error) {
    console.error('Recent jobs error:', error);
  }
}

function renderRecentJobs(jobs) {
  const container = document.getElementById('recentJobs');
  
  if (jobs.length === 0) {
    container.innerHTML = '<div class="empty">No jobs yet</div>';
    return;
  }

  container.innerHTML = jobs.map(job => {
    const statusColors = {
      PENDING: 'pending',
      RUNNING: 'running',
      COMPLETED: 'completed',
      FAILED: 'failed',
      DLQ: 'dlq'
    };

    return `
      <div class="job-item">
        <div class="job-info">
          <div class="job-id">${job.id.substring(0, 16)}...</div>
          <div>
            <span class="job-status-badge ${statusColors[job.status]}">${job.status}</span>
            <span style="color: #6a6a6a; font-size: 10px;">${job.attempts}/${job.maxAttempts} attempts</span>
          </div>
        </div>
        <div class="job-actions">
          <button class="btn-small" onclick="showJobDetail('${job.id}')">View</button>
        </div>
      </div>
    `;
  }).join('');
}

// Test Scenarios
async function runScenario(scenarioType) {
  if (!apiKey) {
    showToast('Please connect first', 'error');
    return;
  }

  const btn = event.target.closest('.scenario-btn');
  if (btn) {
    btn.classList.add('running');
    btn.style.pointerEvents = 'none';
  }

  addActivity('info', `Running scenario: ${scenarioType}`);
  
  try {
    switch(scenarioType) {
      case 'success':
        await createJob({ 
          action: 'calculate_statistics', 
          numbers: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
          failureRate: 0 // 0% chance of failure - guaranteed success
        });
        addActivity('success', '✅ Success scenario: Statistics calculation job (0% failure rate)');
        break;
      case 'retry':
        await createJob({ 
          action: 'calculate_statistics', 
          numbers: [10, 20, 30, 40, 50],
          failureRate: 0.7 // 70% chance of failure - will retry
        }, 3);
        addActivity('warn', '🔄 Retry scenario: Job has 70% failure rate, will retry up to 3 times');
        break;
      case 'dlq':
        await createJob({ 
          action: 'calculate_statistics', 
          numbers: [10, 20, 30],
          failureRate: 1.0 // 100% chance of failure - will go to DLQ
        }, 2);
        addActivity('warn', '💀 DLQ scenario: Job has 100% failure rate, will move to DLQ after 2 attempts');
        break;
      case 'concurrency':
        await testConcurrencyLimit();
        break;
      case 'ratelimit':
        await testRateLimit();
        break;
      case 'idempotency':
        await testIdempotency();
        break;
      case 'multiple-workers':
        await createMultipleJobs(5);
        addActivity('info', '🔀 Multiple workers: Created 5 data processing jobs - watch them process');
        break;
      case 'persistence':
        await createJob({ 
          action: 'generate_report', 
          reportType: 'summary',
          data: { test: 'persistence', value: 123 }
        });
        addActivity('info', '💾 Persistence: Report generation job created. Restart server to test persistence.');
        break;
      case 'data-transform':
        await createJob({
          operation: 'transform',
          data: [
            { name: 'John Doe', email: 'JOHN@EXAMPLE.COM' },
            { name: 'Jane Smith', email: 'jane@example.com' }
          ]
        });
        addActivity('info', '🔄 Data Transform: Transforming and normalizing data');
        break;
      case 'data-aggregate':
        await createJob({
          operation: 'aggregate',
          data: [
            { value: 100 },
            { value: 200 },
            { value: 300 },
            { value: 400 },
            { value: 500 }
          ]
        });
        addActivity('info', '📊 Data Aggregate: Calculating sum, average, min, max');
        break;
    }
    showToast(`Scenario "${scenarioType}" started!`, 'success');
  } catch (error) {
    addActivity('error', `❌ Scenario failed: ${error.message}`);
    showToast(`Failed: ${error.message}`, 'error');
  } finally {
    if (btn) {
      setTimeout(() => {
        btn.classList.remove('running');
        btn.style.pointerEvents = 'auto';
      }, 1000);
    }
    refreshAll();
  }
}

async function createJob(payload, maxAttempts = 3, idempotencyKey = null) {
  const body = { payload, maxAttempts };
  if (idempotencyKey) body.idempotencyKey = idempotencyKey;

  const response = await fetch(`${apiUrl}/api/jobs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || `HTTP ${response.status}`);
  }

  const job = await response.json();
  addActivity('success', `Job created: ${job.id.substring(0, 8)}... (${job.status})`);
  return job;
}

async function testConcurrencyLimit() {
  addActivity('info', '⚡ Testing concurrency limit (max 5 running jobs)...');
  
  for (let i = 0; i < 5; i++) {
    await createJob({ action: `concurrency_test_${i}`, shouldFail: false });
  }
  
  try {
    await createJob({ action: 'concurrency_test_6', shouldFail: false });
    addActivity('warn', '⚠️ Concurrency limit not enforced (unexpected)');
  } catch (error) {
    if (error.message.includes('Concurrency limit')) {
      addActivity('success', '✅ Concurrency limit enforced correctly!');
    } else {
      throw error;
    }
  }
}

async function testRateLimit() {
  addActivity('info', '🚦 Testing rate limit (max 10 jobs/minute)...');
  
  let successCount = 0;
  for (let i = 0; i < 12; i++) {
    try {
      await createJob({ action: `ratelimit_test_${i}`, shouldFail: false });
      successCount++;
    } catch (error) {
      if (error.message.includes('Rate limit')) {
        addActivity('success', `✅ Rate limit enforced at job ${i + 1}!`);
        return;
      }
      throw error;
    }
  }
  
  if (successCount >= 11) {
    addActivity('warn', '⚠️ Rate limit not enforced (unexpected)');
  }
}

async function testIdempotency() {
  const key = `idempotency_test_${Date.now()}`;
  addActivity('info', `🔑 Testing idempotency with key: ${key.substring(0, 20)}...`);
  
  const job1 = await createJob({ action: 'idempotency_test' }, 3, key);
  const job2 = await createJob({ action: 'idempotency_test' }, 3, key);
  
  if (job1.id === job2.id) {
    addActivity('success', '✅ Idempotency working - same job ID returned!');
  } else {
    addActivity('error', '❌ Idempotency failed - different job IDs!');
  }
}

async function createMultipleJobs(count) {
  const actions = [
    { action: 'process_data', data: [1, 2, 3, 4, 5], operation: 'aggregate', failureRate: 0.2 },
    { action: 'validate_email', emails: ['user@example.com', 'admin@company.org'], failureRate: 0.3 },
    { action: 'calculate_statistics', numbers: [10, 20, 30, 40, 50], failureRate: 0.1 },
    { action: 'generate_report', reportType: 'summary', data: { sales: 1000, revenue: 50000 }, failureRate: 0.25 },
    { action: 'transform_data', input: { name: 'John', age: 30 }, transformType: 'normalize', failureRate: 0.15 },
  ];
  
  for (let i = 0; i < count; i++) {
    const action = actions[i % actions.length];
    await createJob(action);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

// Payload templates for different actions
// Add failureRate (0-1) to control random failures for demos
const payloadTemplates = {
  process_data: {
    action: 'process_data',
    data: [1, 2, 3, 4, 5, null, 6, 7],
    operation: 'aggregate', // or 'clean', 'transform'
    failureRate: 0.2 // 20% chance of failure
  },
  validate_email: {
    action: 'validate_email',
    emails: ['user@example.com', 'invalid-email', 'admin@company.org'],
    failureRate: 0.15 // 15% chance of failure
  },
  generate_report: {
    action: 'generate_report',
    reportType: 'statistics', // or 'summary', 'full'
    data: {
      sales: 1000,
      revenue: 50000,
      customers: 250
    },
    failureRate: 0.1 // 10% chance of failure
  },
  transform_data: {
    action: 'transform_data',
    input: {
      FirstName: 'John',
      LastName: 'Doe',
      Address: {
        Street: '123 Main St',
        City: 'New York'
      }
    },
    transformType: 'flatten', // or 'normalize', 'enrich'
    failureRate: 0.25 // 25% chance of failure
  },
  calculate_statistics: {
    action: 'calculate_statistics',
    numbers: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
    failureRate: 0.1 // 10% chance of failure
  },
  simulate_api_call: {
    action: 'simulate_api_call',
    endpoint: 'https://api.example.com/users',
    method: 'POST',
    data: {
      name: 'John Doe',
      email: 'john@example.com'
    },
    failureRate: 0.3 // 30% chance of failure (API calls are less reliable)
  },
  process_file: {
    action: 'process_file',
    filename: 'data.csv',
    fileType: 'csv',
    content: 'name,age\nJohn,30\nJane,25',
    operation: 'parse', // or 'validate', 'transform'
    failureRate: 0.2 // 20% chance of failure
  },
  send_notification: {
    action: 'send_notification',
    type: 'email',
    recipient: 'user@example.com',
    message: 'Your order has been processed',
    failureRate: 0.15 // 15% chance of failure
  }
};

function updatePayloadTemplate() {
  const actionType = document.getElementById('actionType').value;
  const payloadTextarea = document.getElementById('customPayload');
  const hint = document.getElementById('payloadHint');
  
  if (actionType === 'custom') {
    payloadTextarea.placeholder = '{"action": "your_action", "failureRate": 0.3}';
    hint.textContent = 'Write your custom JSON payload. Add "failureRate" (0-1) for random failures.';
  } else {
    const template = payloadTemplates[actionType];
    payloadTextarea.value = JSON.stringify(template, null, 2);
    hint.textContent = `Template for ${actionType}. failureRate controls random failures (0-1). Set to 0 for guaranteed success, 1 for guaranteed failure.`;
  }
}

async function handleCustomJob(e) {
  e.preventDefault();
  
  if (!apiKey) {
    showToast('Please connect first', 'error');
    return;
  }

  const payloadText = document.getElementById('customPayload').value.trim();
  const maxAttempts = parseInt(document.getElementById('customMaxAttempts').value) || 3;
  const shouldFail = document.getElementById('shouldFail').value === 'true';

  let payload;
  try {
    payload = JSON.parse(payloadText || '{}');
  } catch (error) {
    showToast('Invalid JSON in payload', 'error');
    return;
  }

  // Add shouldFail for API call simulation if needed
  if (payload.action === 'simulate_api_call' && shouldFail) {
    payload.shouldFail = true;
  }

  try {
    await createJob(payload, maxAttempts);
    showToast('Job created!', 'success');
    refreshAll();
  } catch (error) {
    showToast(`Failed: ${error.message}`, 'error');
  }
}

async function showJobDetail(jobId) {
  try {
    const response = await fetch(`${apiUrl}/api/jobs/${jobId}`, {
      headers: { 'X-API-Key': apiKey },
    });

    if (!response.ok) {
      throw new Error(`Failed to load job: ${response.status}`);
    }

    const job = await response.json();
    
    const detail = `
Job ID: ${job.id}
Status: ${job.status}
Attempts: ${job.attempts}/${job.maxAttempts}
Payload: ${JSON.stringify(job.payload, null, 2)}
${job.result ? `Result: ${JSON.stringify(job.result, null, 2)}` : ''}
${job.errorMessage ? `Error: ${job.errorMessage}` : ''}
Created: ${new Date(job.createdAt).toLocaleString()}
Updated: ${new Date(job.updatedAt).toLocaleString()}
    `;
    
    alert(detail);
  } catch (error) {
    showToast(`Error: ${error.message}`, 'error');
  }
}

function addActivity(type, message) {
  const time = new Date().toLocaleTimeString();
  const item = {
    type,
    message,
    time
  };
  
  activityLog.push(item);
  if (activityLog.length > 100) {
    activityLog.shift();
  }
  
  renderActivity();
}

function renderActivity() {
  const container = document.getElementById('activityFeed');
  container.innerHTML = activityLog.slice(-50).reverse().map(item => {
    return `
      <div class="activity-item ${item.type}">
        <span class="activity-time">[${item.time}]</span>
        <span class="activity-message">${item.message}</span>
      </div>
    `;
  }).join('');
  
  container.scrollTop = 0; // Scroll to top (newest first)
}

function clearActivity() {
  activityLog = [];
  renderActivity();
  addActivity('info', 'Activity feed cleared');
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<div class="toast-message">${message}</div>`;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'slideInRight 0.3s reverse';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Make functions globally available
window.connect = connect;
window.runScenario = runScenario;
window.refreshAll = refreshAll;
window.refreshMetrics = refreshMetrics;
window.showJobDetail = showJobDetail;
window.clearActivity = clearActivity;
window.handleCustomJob = handleCustomJob;
