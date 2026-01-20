/**
 * Enhanced Job Queue Dashboard
 * Features: Create jobs, view details, filter, search
 */

let apiUrl = 'http://localhost:3000';
let apiKey = '';
let autoRefresh = true;
let refreshInterval = null;
let pollInterval = 2000;
let currentFilter = 'all';
let allJobs = [];
let jobsPerStatusLimit = 50; // Fetch 50 per status, but only show 10 most recent

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  console.log('Dashboard loaded');
  
  // Load saved config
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

  // Event listeners
  document.getElementById('connectBtn').addEventListener('click', connect);
  document.getElementById('autoRefreshBtn').addEventListener('click', toggleAutoRefresh);
  document.getElementById('refreshBtn').addEventListener('click', () => {
    if (apiKey) {
      fetchMetrics();
      showToast('Refreshed!', 'success');
    }
  });
  document.getElementById('createJobBtn').addEventListener('click', openCreateJob);
  document.getElementById('createJobForm').addEventListener('submit', handleCreateJob);
  document.getElementById('searchBox').addEventListener('input', handleSearch);
  
  // Filter badges
  document.querySelectorAll('.filter-badge').forEach(badge => {
    badge.addEventListener('click', () => {
      document.querySelectorAll('.filter-badge').forEach(b => b.classList.remove('active'));
      badge.classList.add('active');
      currentFilter = badge.dataset.filter;
      renderJobs();
    });
  });

  // Close modals on outside click
  document.getElementById('jobDetailModal').addEventListener('click', (e) => {
    if (e.target.id === 'jobDetailModal') closeJobDetail();
  });
  document.getElementById('createJobModal').addEventListener('click', (e) => {
    if (e.target.id === 'createJobModal') closeCreateJob();
  });

  // Enter key to connect
  document.getElementById('apiKey').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') connect();
  });

  // Auto-connect if API key is set
  if (apiKey) {
    connect();
  }
  
  console.log('Dashboard initialized');
});

function connect() {
  try {
    apiUrl = document.getElementById('apiUrl').value.trim();
    apiKey = document.getElementById('apiKey').value.trim();

    if (!apiUrl || !apiKey) {
      showError('Please provide both API URL and API Key');
      return;
    }

    localStorage.setItem('dashboard_apiUrl', apiUrl);
    localStorage.setItem('dashboard_apiKey', apiKey);

    updateConnectionStatus('connecting');
    hideError();
    fetchMetrics();
    
    if (autoRefresh) {
      startAutoRefresh();
    }
  } catch (error) {
    console.error('Connect error:', error);
    showError(`Connection error: ${error.message}`);
  }
}

function toggleAutoRefresh() {
  autoRefresh = !autoRefresh;
  const btn = document.getElementById('autoRefreshBtn');
  btn.textContent = `Auto Refresh: ${autoRefresh ? 'ON' : 'OFF'}`;
  
  if (autoRefresh) {
    startAutoRefresh();
  } else {
    stopAutoRefresh();
  }
}

function startAutoRefresh() {
  stopAutoRefresh();
  refreshInterval = setInterval(fetchMetrics, pollInterval);
}

function stopAutoRefresh() {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }
}

function updateConnectionStatus(status) {
  const statusEl = document.getElementById('connectionStatus');
  statusEl.className = `status ${status}`;
  statusEl.textContent = status === 'connected' ? 'Connected' : 
                         status === 'connecting' ? 'Connecting...' : 'Disconnected';
}

async function fetchMetrics() {
  try {
    const response = await fetch(`${apiUrl}/api/metrics`, {
      headers: { 'X-API-Key': apiKey },
    });

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Invalid API key');
      }
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    updateStats(data.jobs);
    updateConnectionStatus('connected');
    hideError();

    await fetchRecentJobs();
    
  } catch (error) {
    console.error('Fetch metrics error:', error);
    updateConnectionStatus('disconnected');
    showError(`Connection error: ${error.message}`);
    stopAutoRefresh();
  }
}

function updateStats(jobs) {
  const statsEl = document.getElementById('stats');
  
  statsEl.innerHTML = `
    <div class="stat-card pending" onclick="filterByStatus('PENDING')">
      <h3>Pending</h3>
      <div class="value">${jobs.pending || 0}</div>
    </div>
    <div class="stat-card running" onclick="filterByStatus('RUNNING')">
      <h3>Running</h3>
      <div class="value">${jobs.running || 0}</div>
    </div>
    <div class="stat-card completed" onclick="filterByStatus('COMPLETED')">
      <h3>Completed</h3>
      <div class="value">${jobs.completed || 0}</div>
    </div>
    <div class="stat-card failed" onclick="filterByStatus('FAILED')">
      <h3>Failed</h3>
      <div class="value">${jobs.failed || 0}</div>
    </div>
    <div class="stat-card dlq" onclick="filterByStatus('DLQ')">
      <h3>DLQ</h3>
      <div class="value">${jobs.dlq || 0}</div>
    </div>
    <div class="stat-card" onclick="filterByStatus('all')">
      <h3>Total</h3>
      <div class="value">${jobs.total || 0}</div>
    </div>
  `;
}

function filterByStatus(status) {
  currentFilter = status;
  document.querySelectorAll('.filter-badge').forEach(b => {
    b.classList.toggle('active', b.dataset.filter === status);
  });
  renderJobs();
}

async function fetchRecentJobs() {
  const jobsTableEl = document.getElementById('jobsTable');
  const dlqTableEl = document.getElementById('dlqTable');

  try {
    const activeStatuses = ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED'];
    allJobs = [];

    for (const status of activeStatuses) {
      try {
        const response = await fetch(`${apiUrl}/api/jobs/list/${status}?limit=${jobsPerStatusLimit}`, {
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
    renderJobs();

    // Fetch DLQ jobs
    try {
      const dlqResponse = await fetch(`${apiUrl}/api/jobs/list/DLQ?limit=${jobsPerStatusLimit}`, {
        headers: { 'X-API-Key': apiKey },
      });
      
      if (dlqResponse.ok) {
        const dlqData = await dlqResponse.json();
        renderDlqJobs(dlqData.jobs);
      } else {
        dlqTableEl.innerHTML = '<div class="empty">Failed to load DLQ jobs</div>';
      }
    } catch (err) {
      dlqTableEl.innerHTML = '<div class="empty">Error loading DLQ jobs</div>';
    }

  } catch (error) {
    console.error('Error fetching job lists:', error);
    jobsTableEl.innerHTML = '<div class="empty">Error loading jobs</div>';
  }
}

function renderJobs() {
  const jobsTableEl = document.getElementById('jobsTable');
  const searchTerm = document.getElementById('searchBox').value.toLowerCase();
  
  let filteredJobs = allJobs;
  
  // Apply filter
  if (currentFilter !== 'all') {
    filteredJobs = filteredJobs.filter(job => job.status === currentFilter);
  }
  
  // Apply search
  if (searchTerm) {
    filteredJobs = filteredJobs.filter(job => 
      job.id.toLowerCase().includes(searchTerm)
    );
  }

  // Limit to 10 most recent jobs
  const displayJobs = filteredJobs.slice(0, 10);
  const totalFiltered = filteredJobs.length;

  if (displayJobs.length > 0) {
    const showingText = totalFiltered > 10 
      ? `Showing 10 most recent of ${totalFiltered} jobs`
      : `Showing ${totalFiltered} job${totalFiltered !== 1 ? 's' : ''}`;
    
    jobsTableEl.innerHTML = `
      <div style="margin-bottom: 12px; color: #858585; font-size: 13px; font-weight: 500;">
        ${showingText}
      </div>
      <div style="max-height: 500px; overflow-y: auto; border: 1px solid #3e3e42; border-radius: 8px;">
        <table style="margin: 0;">
          <thead style="position: sticky; top: 0; background: #252526; z-index: 10; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">
            <tr>
              <th>ID</th>
              <th>Status</th>
              <th>Attempts</th>
              <th>Created</th>
              <th>Updated</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${displayJobs.map(job => `
              <tr onclick="showJobDetail('${job.id}')">
                <td style="font-family: monospace; font-size: 12px;">${job.id.substring(0, 12)}...</td>
                <td><span class="badge ${job.status.toLowerCase()}">${job.status}</span></td>
                <td>${job.attempts}/${job.maxAttempts}</td>
                <td>${formatDate(job.createdAt)}</td>
                <td>${formatDate(job.updatedAt)}</td>
                <td><button onclick="event.stopPropagation(); showJobDetail('${job.id}')" style="padding: 4px 8px; font-size: 11px;">View</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } else {
    jobsTableEl.innerHTML = '<div class="empty"><div class="empty-icon">📭</div>No jobs found</div>';
  }
}

function renderDlqJobs(dlqJobs) {
  const dlqTableEl = document.getElementById('dlqTable');

  if (dlqJobs.length > 0) {
    dlqTableEl.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Attempts</th>
            <th>Error</th>
            <th>Failed At</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${dlqJobs.map(job => `
            <tr onclick="showJobDetail('${job.id}')">
              <td style="font-family: monospace; font-size: 12px;">${job.id.substring(0, 12)}...</td>
              <td>${job.attempts}/${job.maxAttempts}</td>
              <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${job.errorMessage || 'N/A'}">${job.errorMessage || 'N/A'}</td>
              <td>${job.failedAt ? formatDate(job.failedAt) : 'N/A'}</td>
              <td><button onclick="event.stopPropagation(); showJobDetail('${job.id}')" style="padding: 4px 8px; font-size: 11px;">View</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } else {
    dlqTableEl.innerHTML = '<div class="empty"><div class="empty-icon">✅</div>No DLQ jobs - All good!</div>';
  }
}

async function showJobDetail(jobId) {
  const modal = document.getElementById('jobDetailModal');
  const content = document.getElementById('jobDetailContent');
  
  modal.classList.add('active');
  content.innerHTML = '<div class="loading">Loading job details...</div>';

  try {
    const response = await fetch(`${apiUrl}/api/jobs/${jobId}`, {
      headers: { 'X-API-Key': apiKey },
    });

    if (!response.ok) {
      throw new Error(`Failed to load job: ${response.status}`);
    }

    const job = await response.json();
    
    content.innerHTML = `
      <div class="detail-row">
        <div class="detail-label">Job ID</div>
        <div class="detail-value" style="font-family: monospace; font-size: 12px;">${job.id}</div>
      </div>
      <div class="detail-row">
        <div class="detail-label">Status</div>
        <div class="detail-value"><span class="badge ${job.status.toLowerCase()}">${job.status}</span></div>
      </div>
      <div class="detail-row">
        <div class="detail-label">Attempts</div>
        <div class="detail-value">${job.attempts} / ${job.maxAttempts}</div>
      </div>
      <div class="detail-row">
        <div class="detail-label">Payload</div>
        <div class="detail-value">
          <pre>${JSON.stringify(job.payload, null, 2)}</pre>
        </div>
      </div>
      ${job.result ? `
      <div class="detail-row">
        <div class="detail-label">Result</div>
        <div class="detail-value">
          <pre>${JSON.stringify(job.result, null, 2)}</pre>
        </div>
      </div>
      ` : ''}
      ${job.errorMessage ? `
      <div class="detail-row">
        <div class="detail-label">Error</div>
        <div class="detail-value" style="color: #f48771;">${job.errorMessage}</div>
      </div>
      ` : ''}
      ${job.idempotencyKey ? `
      <div class="detail-row">
        <div class="detail-label">Idempotency Key</div>
        <div class="detail-value" style="font-family: monospace;">${job.idempotencyKey}</div>
      </div>
      ` : ''}
      <div class="detail-row">
        <div class="detail-label">Created At</div>
        <div class="detail-value">${formatDate(job.createdAt)}</div>
      </div>
      <div class="detail-row">
        <div class="detail-label">Updated At</div>
        <div class="detail-value">${formatDate(job.updatedAt)}</div>
      </div>
      ${job.completedAt ? `
      <div class="detail-row">
        <div class="detail-label">Completed At</div>
        <div class="detail-value">${formatDate(job.completedAt)}</div>
      </div>
      ` : ''}
      ${job.failedAt ? `
      <div class="detail-row">
        <div class="detail-label">Failed At</div>
        <div class="detail-value">${formatDate(job.failedAt)}</div>
      </div>
      ` : ''}
    `;
  } catch (error) {
    content.innerHTML = `<div class="error">Error loading job: ${error.message}</div>`;
  }
}

function closeJobDetail() {
  document.getElementById('jobDetailModal').classList.remove('active');
}

function openCreateJob() {
  if (!apiKey) {
    showError('Please connect first');
    return;
  }
  document.getElementById('createJobModal').classList.add('active');
}

function closeCreateJob() {
  document.getElementById('createJobModal').classList.remove('active');
  document.getElementById('createJobForm').reset();
}

async function handleCreateJob(e) {
  e.preventDefault();
  
  const payloadText = document.getElementById('jobPayload').value.trim();
  const idempotencyKey = document.getElementById('idempotencyKey').value.trim();
  const maxAttempts = parseInt(document.getElementById('maxAttempts').value) || 3;

  // Parse JSON payload
  let payload;
  try {
    payload = JSON.parse(payloadText);
  } catch (error) {
    showToast('Invalid JSON in payload', 'error');
    return;
  }

  try {
    const requestBody = {
      payload,
      maxAttempts,
    };

    if (idempotencyKey) {
      requestBody.idempotencyKey = idempotencyKey;
    }

    const response = await fetch(`${apiUrl}/api/jobs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    const job = await response.json();
    showToast(`Job created successfully! ID: ${job.id.substring(0, 8)}...`, 'success');
    closeCreateJob();
    
    // Refresh jobs
    setTimeout(() => {
      fetchMetrics();
    }, 500);
    
  } catch (error) {
    showToast(`Failed to create job: ${error.message}`, 'error');
  }
}

function handleSearch() {
  renderJobs();
}

function formatDate(dateString) {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleString();
}

function showError(message) {
  const errorEl = document.getElementById('error');
  errorEl.textContent = message;
  errorEl.style.display = 'block';
}

function hideError() {
  document.getElementById('error').style.display = 'none';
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

// Removed loadMoreJobs - now showing only 10 most recent with scrollable view

// Make functions globally available
window.connect = connect;
window.toggleAutoRefresh = toggleAutoRefresh;
window.showJobDetail = showJobDetail;
window.closeJobDetail = closeJobDetail;
window.filterByStatus = filterByStatus;
window.loadMoreJobs = loadMoreJobs;
