// State management
let currentAnalysis = null;
const TEST_MODE = false; // Set to false for real page parsing (fallback still available)

// Confidence score calculation
function calculateConfidence(data) {
  let score = 0;
  let maxScore = 0;
  
  const requiredFields = {
    job_title: 20,
    female_salary: 25,
    male_salary: 25,
    location: 10,
    gap_percent: 20
  };
  
  for (const [field, weight] of Object.entries(requiredFields)) {
    maxScore += weight;
    if (data[field] !== undefined && data[field] !== null && data[field] !== '') {
      score += weight;
    }
  }

  // If data source is estimated or unknown, cap confidence to avoid 100%
  const source = (data.data_source || '').toLowerCase();
  if (source.includes('estimated') || source.includes('national average')) {
    score = Math.min(score, maxScore * 0.6); // cap at 60%
  }
  if (source.includes('wolfram')) {
    score = Math.min(score, maxScore * 0.85); // cap at 85% for Wolfram-only data
  }
  
  return Math.round((score / maxScore) * 100);
}

// Get confidence level text
function getConfidenceLevel(score) {
  if (score >= 80) return { text: 'High Confidence', class: 'confidence-high', emoji: '✅' };
  if (score >= 60) return { text: 'Moderate Confidence', class: 'confidence-medium', emoji: '⚠️' };
  return { text: 'Low Confidence', class: 'confidence-low', emoji: '❌' };
}

// Test/Fallback data
const FALLBACK_DATA = {
  success: true,
  job_title: 'Software Engineer',
  location: 'California',
  female_salary: 150000,
  female_salary_formatted: '$150,000',
  male_salary: 180000,
  male_salary_formatted: '$180,000',
  gap_dollars: 30000,
  gap_dollars_formatted: '$30,000',
  gap_percent: 16.7,
  cents_per_dollar: 0.83,
  monthly_gap_formatted: '$2,500',
  lifetime_loss_formatted: '$1,200,000',
  negotiation_target: 180000,
  negotiation_target_formatted: '$180,000',
  increase_percent: 20,
  wolfram_tips: [
    'Document your achievements and quantifiable impact',
    'Research market benchmarks for Software Engineer roles',
    'Practice negotiation scripts before the conversation',
    'Ask for total compensation, not just base salary',
    'Request everything in writing once agreed'
  ]
};

// UI Elements
const loadingEl = document.getElementById('loading');
const errorEl = document.getElementById('error');
const resultsEl = document.getElementById('results');
const manualInputEl = document.getElementById('manual-input');

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('open-web')?.addEventListener('click', () => {
    chrome.tabs.create({ url: 'http://localhost:3000' });
  });
  document.getElementById('analyze-page')?.addEventListener('click', () => {
    console.log('🔵 PayFair: ANALYZE PAGE button clicked');
    runPageAnalysis();
  });
  
  // Test button (for development)
  const testBtn = document.getElementById('test-btn');
  if (testBtn) {
    testBtn.addEventListener('click', () => {
      console.log('PayFair: Using test data');
      currentAnalysis = FALLBACK_DATA;
      displayResults(FALLBACK_DATA);
      showResults();
    });
  }

  runPageAnalysis();
});

async function runPageAnalysis() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    console.log('🔵 PayFair: Active tab URL:', tab?.url);
    
    // For testing: allow any page
    if (!tab?.url) {
      console.warn('🔴 PayFair: No tab URL detected');
      if (TEST_MODE) {
        console.log('Test mode: No tab URL, using fallback data');
        analyzeJob({
          job_title: 'Software Engineer',
          location: 'California',
          years_exp: 5
        });
      } else {
        showManualInput('Unable to read current tab.');
      }
      return;
    }
    
    const isJobPage = tab.url.includes('linkedin.com') || tab.url.includes('handshake.com');
    console.log('🔵 PayFair: Is job page?', isJobPage);
    
    if (isJobPage) {
      console.log('🔵 PayFair: Sending GET_JOB_DATA message to tab', tab.id);
      chrome.tabs.sendMessage(tab.id, { type: 'GET_JOB_DATA' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('🔴 PayFair: GET_JOB_DATA error:', chrome.runtime.lastError.message);
          if (TEST_MODE) {
            console.log('Test mode: Using fallback data due to content script error');
            analyzeJob({
              job_title: 'Software Engineer',
              location: 'United States',
              years_exp: 3
            });
          } else {
            showManualInput('Content script not loaded. Try reloading the page and extension.');
          }
          return;
        }
        
        console.log('🔵 PayFair: GET_JOB_DATA response:', response);
        
        if (!response) {
          console.warn('🔴 PayFair: GET_JOB_DATA returned no response');
          if (TEST_MODE) {
            console.log('Test mode: Using fallback data');
            analyzeJob({
              job_title: 'Software Engineer',
              location: 'United States',
              years_exp: 3
            });
          } else {
            showManualInput('No response from page. Reload extension and page.');
          }
          return;
        }
        
        if (response && response.data && response.data.job_title) {
          console.log('✅ PayFair: Job data received from content script:', response.data);
          analyzeJob(response.data);
        } else {
          console.warn('🔴 PayFair: No job data detected on page', response);
          showManualInput('Could not find job details on this page. Try refreshing or using manual entry.');
        }
      });
    } else {
      console.log('🔴 PayFair: Not a job page, URL:', tab.url);
      // Not a job posting page
      if (TEST_MODE) {
        console.log('Test mode: Not a job page, using fallback data');
        showResults();
        currentAnalysis = FALLBACK_DATA;
        displayResults(FALLBACK_DATA);
      } else {
        showManualInput('Open a LinkedIn or Handshake job posting page.');
      }
    }
  } catch (error) {
    console.error('🔴 PayFair: Popup init error:', error);
    if (TEST_MODE) {
      console.log('Test mode: Error caught, using fallback data');
      analyzeJob({
        job_title: 'Software Engineer',
        location: 'United States',
        years_exp: 3
      });
    } else {
      showError('Failed to initialize extension');
    }
  }
}

// Show different states
function showLoading() {
  loadingEl.classList.remove('hidden');
  errorEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
  manualInputEl.classList.add('hidden');
}

function showError(message) {
  loadingEl.classList.add('hidden');
  errorEl.classList.remove('hidden');
  resultsEl.classList.add('hidden');
  manualInputEl.classList.add('hidden');
  
  document.getElementById('error-message').textContent = message;
}

function showResults() {
  loadingEl.classList.add('hidden');
  errorEl.classList.add('hidden');
  resultsEl.classList.remove('hidden');
  manualInputEl.classList.add('hidden');
}

function showManualInput(message) {
  loadingEl.classList.add('hidden');
  errorEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
  manualInputEl.classList.remove('hidden');
  if (message) {
    const helper = manualInputEl.querySelector('.helper-text');
    if (helper) helper.textContent = message;
  }
}

// Analyze job posting
async function analyzeJob(data) {
  console.log('🔵 PayFair: Starting analysis with data:', data);
  showLoading();
  
  try {
    // Real parsing mode: only send available data to backend
    console.log('🔵 PayFair: Sending ANALYZE_JOB message to service worker');
    
    // Send to background script for analysis
    const response = await chrome.runtime.sendMessage({
      type: 'ANALYZE_JOB',
      data: data
    });
    
    console.log('🔵 PayFair: Service worker response:', response);
    
    if (response.success && response.result) {
      console.log('✅ PayFair: Analysis successful:', response.result);
      currentAnalysis = response.result;
      // Calculate confidence based on available data
      currentAnalysis.confidence_score = calculateConfidence(response.result);
      currentAnalysis.confidence_level = getConfidenceLevel(currentAnalysis.confidence_score);
      displayResults(currentAnalysis);
      showResults();
    } else {
      console.error('🔴 PayFair: Analysis failed:', response.error);
      showError(response.error || 'Analysis failed');
    }
    
  } catch (error) {
    console.error('🔴 PayFair: Analysis error:', error);
    // Fallback to partial data if available
    if (data.job_title) {
      console.log('⚠️ PayFair: Partial analysis with minimal data:', data);
      const partialResult = {
        ...data,
        confidence_score: calculateConfidence(data),
        confidence_level: getConfidenceLevel(calculateConfidence(data)),
        partial: true
      };
      currentAnalysis = partialResult;
      displayResults(partialResult);
      showResults();
    } else {
      showError('Could not analyze - no job data found');
    }
  }
}

// Display results in UI
function displayResults(result) {
  console.log('PayFair: Displaying results:', result);
  
  // Safe element setter with fallback
  const setContent = (id, value, fallback = null) => {
    const el = document.getElementById(id);
    if (el) {
      if (value !== undefined && value !== null && value !== '') {
        el.textContent = String(value);
        el.parentElement?.classList.remove('hidden');
      } else if (fallback !== null) {
        el.textContent = fallback;
        el.parentElement?.classList.remove('hidden');
      } else {
        // Hide field if no data
        el.parentElement?.classList.add('hidden');
      }
    }
  };
  
  const setHidden = (id, condition) => {
    const el = document.getElementById(id);
    if (el) {
      if (condition) {
        el.parentElement?.classList.add('hidden');
      } else {
        el.parentElement?.classList.remove('hidden');
      }
    }
  };
  
  // Job info (always show)
  setContent('job-title', result.job_title);
  setContent('job-location', result.location || 'Location not detected');
  
  // Confidence score (always show)
  const confidenceEl = document.getElementById('confidence-score');
  if (confidenceEl && result.confidence_score !== undefined) {
    const conf = result.confidence_level;
    confidenceEl.textContent = `${conf.emoji} ${result.confidence_score}% - ${conf.text}`;
    confidenceEl.className = `confidence-badge ${conf.class}`;
  }
  
  // Data quality indicator
  const dataQualityEl = document.getElementById('data-quality');
  if (dataQualityEl) {
    const missingFields = [];
    if (!result.female_salary) missingFields.push('Female Salary');
    if (!result.male_salary) missingFields.push('Male Salary');
    if (!result.gap_dollars) missingFields.push('Gap Data');
    
    if (missingFields.length > 0) {
      dataQualityEl.textContent = `ℹ️ Missing: ${missingFields.join(', ')}`;
      dataQualityEl.classList.add('data-quality-warning');
    } else {
      dataQualityEl.classList.add('hidden');
    }
  }
  
  // Salaries (show only if available)
  if (result.female_salary_formatted || result.female_salary) {
    setContent('female-salary', 
      result.female_salary_formatted || `$${(result.female_salary || 0).toLocaleString()}`);
    setHidden('female-salary', false);
  } else {
    setHidden('female-salary', true);
  }
  
  if (result.male_salary_formatted || result.male_salary) {
    setContent('male-salary', 
      result.male_salary_formatted || `$${(result.male_salary || 0).toLocaleString()}`);
    setHidden('male-salary', false);
  } else {
    setHidden('male-salary', true);
  }
  
  // Gap metrics (show only if available)
  if (result.gap_dollars_formatted || result.gap_dollars) {
    const gapText = result.gap_dollars_formatted 
      ? `${result.gap_dollars_formatted} (${result.gap_percent}%)`
      : `$${(result.gap_dollars || 0).toLocaleString()} (${result.gap_percent || 0}%)`;
    setContent('annual-gap', gapText);
    setHidden('annual-gap', false);
  } else {
    setHidden('annual-gap', true);
  }
  
  if (result.cents_per_dollar) {
    setContent('per-dollar', `$${result.cents_per_dollar.toFixed(2)}`);
    setHidden('per-dollar', false);
  } else {
    setHidden('per-dollar', true);
  }
  
  if (result.monthly_gap_formatted) {
    setContent('monthly-gap', result.monthly_gap_formatted);
    setHidden('monthly-gap', false);
  } else {
    setHidden('monthly-gap', true);
  }
  
  if (result.lifetime_loss_formatted) {
    setContent('lifetime-loss', result.lifetime_loss_formatted);
    setHidden('lifetime-loss', false);
  } else {
    setHidden('lifetime-loss', true);
  }
  
  // Negotiation tips (show only if available)
  if (result.negotiation_target_formatted || result.negotiation_target) {
    const targetSalary = result.negotiation_target_formatted 
      || `$${(result.negotiation_target || result.male_salary || 0).toLocaleString()}`;
    setContent('target-salary', targetSalary);
    setHidden('target-salary', false);
  } else {
    setHidden('target-salary', true);
  }
  
  if (result.increase_percent) {
    setContent('increase-needed', `${result.increase_percent}% raise`);
    setHidden('increase-needed', false);
  } else {
    setHidden('increase-needed', true);
  }
  
  // Wolfram tips (show only if available)
  if (result.wolfram_tips && result.wolfram_tips.length > 0) {
    const tipsEl = document.getElementById('wolfram-tips');
    if (tipsEl) {
      tipsEl.innerHTML = '<ul>' + 
        result.wolfram_tips.map(tip => `<li>${tip}</li>`).join('') +
        '</ul>';
      tipsEl.parentElement?.classList.remove('hidden');
    }
  } else {
    const tipsEl = document.getElementById('wolfram-tips');
    if (tipsEl) {
      tipsEl.parentElement?.classList.add('hidden');
    }
  }
  
  console.log('PayFair: Results displayed - Confidence: ' + result.confidence_score + '%');
}

// Copy data button
document.getElementById('copy-data')?.addEventListener('click', () => {
  if (!currentAnalysis) return;
  
  const text = `
PayFair Analysis - ${currentAnalysis.job_title}

Female Salary: ${currentAnalysis.female_salary_formatted}
Male Salary: ${currentAnalysis.male_salary_formatted}
Pay Gap: ${currentAnalysis.gap_dollars_formatted} (${currentAnalysis.gap_percent}%)
Women earn: $${currentAnalysis.cents_per_dollar.toFixed(2)} per dollar

Negotiation Target: ${currentAnalysis.negotiation_target_formatted}
  `.trim();
  
  navigator.clipboard.writeText(text);
  
  // Show feedback
  const btn = document.getElementById('copy-data');
  const originalText = btn.textContent;
  btn.textContent = '✓ Copied!';
  setTimeout(() => btn.textContent = originalText, 2000);
});

// Retry button
document.getElementById('retry-btn')?.addEventListener('click', () => {
  location.reload();
});

// Debug panel toggle
const debugToggle = document.getElementById('debug-toggle');
const debugPanel = document.getElementById('debug-panel');
const debugContent = document.getElementById('debug-content');

if (debugToggle) {
  debugToggle.addEventListener('click', (e) => {
    e.preventDefault();
    debugPanel.classList.toggle('hidden');
    if (!debugPanel.classList.contains('hidden')) {
      updateDebugPanel();
    }
  });
}

function updateDebugPanel() {
  if (!debugContent) return;
  
  // Get the last detected job data from the current tab
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    
    chrome.tabs.sendMessage(tabs[0].id, { type: 'GET_JOB_DATA' }, (response) => {
      if (chrome.runtime.lastError) {
        debugContent.innerHTML = '<div class="debug-item"><span class="debug-missing">Error: Could not get data from page</span></div>';
        return;
      }
      
      const data = response?.data;
      if (!data) {
        debugContent.innerHTML = '<div class="debug-item"><span class="debug-missing">No data detected on page</span></div>';
        return;
      }
      
      // Format the extracted data
      let html = '';
      const fields = Object.keys(data).sort();
      
      fields.forEach(key => {
        const value = data[key];
        const valueStr = String(value).substring(0, 100);
        html += `<div class="debug-item"><span class="debug-key">${key}:</span> <span class="debug-value">${valueStr}</span></div>`;
      });
      
      // Show missing required fields
      const requiredFields = ['job_title', 'location', 'salary', 'years_exp'];
      const missingFields = requiredFields.filter(f => !data[f]);
      
      if (missingFields.length > 0) {
        html += `<div class="debug-item" style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #e5e7eb;">`;
        html += `<span class="debug-missing">Missing: ${missingFields.join(', ')}</span></div>`;
      }
      
      debugContent.innerHTML = html;
    });
  });
}

// Update debug panel when results are displayed
const originalDisplayResults = window.displayResults;
if (originalDisplayResults) {
  window.displayResults = function(result) {
    originalDisplayResults.call(this, result);
    // Update debug panel if visible
    if (!document.getElementById('debug-panel')?.classList.contains('hidden')) {
      setTimeout(updateDebugPanel, 100);
    }
  };
}