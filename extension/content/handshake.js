// Handshake job posting detector
console.log('PayFair: Handshake content script loaded');

let wolframExtractUrl = null; // loaded from chrome.storage

async function getWolframExtractUrl() {
  if (wolframExtractUrl !== null) return wolframExtractUrl;
  try {
    const stored = await chrome.storage?.local?.get('wolframExtractUrl');
    wolframExtractUrl = stored?.wolframExtractUrl || 'http://localhost:5001/api/wolfram/extract';
    return wolframExtractUrl;
  } catch (err) {
    console.warn('PayFair: unable to read wolframExtractUrl from storage', err.message);
    wolframExtractUrl = 'http://localhost:5001/api/wolfram/extract';
    return wolframExtractUrl;
  }
}

function ensureHighlightStyles() {
  if (document.getElementById('payfair-highlight-style')) return;
  const style = document.createElement('style');
  style.id = 'payfair-highlight-style';
  style.textContent = `
    .payfair-highlight { background: rgba(255, 230, 150, 0.5); outline: 2px solid #f59e0b; border-radius: 4px; padding: 2px; transition: all 0.3s ease; }
    .payfair-highlight[data-payfair-label]::after { content: attr(data-payfair-label); display: inline-block; margin-left: 6px; padding: 2px 6px; background: #111827; color: #fff; border-radius: 4px; font-size: 11px; font-weight: 600; }
    .payfair-scanner-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: 9999; pointer-events: none; }
    .payfair-scanner-line { position: absolute; width: 100%; height: 2px; background: linear-gradient(90deg, transparent 0%, #667eea 50%, transparent 100%); box-shadow: 0 0 10px rgba(102, 126, 234, 0.6); animation: scanDown 3s ease-out forwards; }
    .payfair-scanner-cursor { position: fixed; width: 24px; height: 24px; border-radius: 50%; border: 2px solid #667eea; background: rgba(102, 126, 234, 0.1); box-shadow: 0 0 15px rgba(102, 126, 234, 0.5), inset 0 0 8px rgba(102, 126, 234, 0.3); z-index: 9998; pointer-events: none; animation: pulse 1s infinite; }
    .payfair-scanner-pulse { position: fixed; width: 24px; height: 24px; border-radius: 50%; border: 2px solid #667eea; background: transparent; z-index: 9997; pointer-events: none; animation: expandPulse 0.8s ease-out forwards; }
    @keyframes scanDown { from { top: 0; opacity: 1; } to { top: 100vh; opacity: 0; } }
    @keyframes pulse { 0%, 100% { box-shadow: 0 0 15px rgba(102, 126, 234, 0.5), inset 0 0 8px rgba(102, 126, 234, 0.3); } 50% { box-shadow: 0 0 20px rgba(102, 126, 234, 0.8), inset 0 0 12px rgba(102, 126, 234, 0.5); } }
    @keyframes expandPulse { from { width: 24px; height: 24px; box-shadow: 0 0 5px rgba(102, 126, 234, 0.8); opacity: 1; } to { width: 60px; height: 60px; box-shadow: 0 0 0 rgba(102, 126, 234, 0); opacity: 0; } }
    .payfair-find-notification { position: fixed; right: 20px; background: white; border-left: 4px solid #10b981; border-radius: 8px; padding: 12px 16px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); font-size: 13px; font-weight: 500; z-index: 9996; animation: slideInRight 0.4s ease-out; max-width: 300px; }
    @keyframes slideInRight { from { transform: translateX(400px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
    .payfair-find-notification.error { border-left-color: #ef4444; }
    .payfair-find-notification.warning { border-left-color: #f59e0b; }
  `;
  document.head.appendChild(style);
}

function highlightElement(el, label) {
  if (!el) return;
  ensureHighlightStyles();
  el.classList.add('payfair-highlight');
  el.setAttribute('data-payfair-label', label);
}

// Visual parser animation
function animateParserScan(element, label, delay = 0) {
  setTimeout(() => {
    if (!element) return;
    
    ensureHighlightStyles();
    const rect = element.getBoundingClientRect();
    const scrollY = window.scrollY;
    const y = rect.top + scrollY + rect.height / 2;
    const x = rect.left + rect.width / 2;
    
    // Create cursor
    const cursor = document.createElement('div');
    cursor.className = 'payfair-scanner-cursor';
    cursor.style.top = y + 'px';
    cursor.style.left = x + 'px';
    document.body.appendChild(cursor);
    
    // Create pulse effect
    const pulse = document.createElement('div');
    pulse.className = 'payfair-scanner-pulse';
    pulse.style.top = y + 'px';
    pulse.style.left = x + 'px';
    document.body.appendChild(pulse);
    
    // Create notification
    const notification = document.createElement('div');
    notification.className = 'payfair-find-notification';
    notification.textContent = `✓ Found: ${label}`;
    notification.style.top = (20 + (delay / 300) * 80) + 'px';
    document.body.appendChild(notification);
    
    // Highlight the element
    element.classList.add('payfair-highlight');
    element.setAttribute('data-payfair-label', label);
    element.style.animation = 'none';
    setTimeout(() => {
      element.style.animation = '';
    }, 10);
    
    // Clean up
    setTimeout(() => {
      cursor.remove();
      pulse.remove();
    }, 800);
    
    setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transition = 'opacity 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, 2500);
  }, delay);
}

// Scan animation overlay
function startScannerAnimation() {
  ensureHighlightStyles();
  const overlay = document.createElement('div');
  overlay.className = 'payfair-scanner-overlay';
  
  const scanLine = document.createElement('div');
  scanLine.className = 'payfair-scanner-line';
  overlay.appendChild(scanLine);
  
  document.body.appendChild(overlay);
  
  setTimeout(() => overlay.remove(), 3000);
}

function highlightMatches(el, phrases = []) {
  if (!el || !phrases.length) return;
  ensureHighlightStyles();
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  phrases.forEach((phrase) => {
    if (!phrase || phrase.length < 3) return;
    nodes.forEach((node) => {
      const text = node.textContent;
      const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
      if (idx !== -1) {
        const span = document.createElement('span');
        span.className = 'payfair-highlight';
        span.setAttribute('data-payfair-label', 'Wolfram');
        const before = document.createTextNode(text.slice(0, idx));
        const match = document.createTextNode(text.slice(idx, idx + phrase.length));
        const after = document.createTextNode(text.slice(idx + phrase.length));
        span.appendChild(match);
        const parent = node.parentNode;
        parent.insertBefore(before, node);
        parent.insertBefore(span, node);
        parent.insertBefore(after, node);
        parent.removeChild(node);
      }
    });
  });
}

function extractHandshakeJobData() {
  try {
    // Start scanner animation
    startScannerAnimation();
    let scanDelay = 200;
    
    // Handshake-specific selectors - try multiple options
    const titleEl = document.querySelector('[data-hook="job-title"]') ||
                    document.querySelector('h1[class*="title"]') ||
                    document.querySelector('h1');
    const jobTitle = titleEl?.textContent?.trim();
    
    console.log('PayFair: Found Handshake title element:', titleEl);
    console.log('PayFair: Extracted job title:', jobTitle);
    if (titleEl && jobTitle) {
      animateParserScan(titleEl, 'Job Title', scanDelay);
      scanDelay += 300;
    }
    
    // Extract location
    const locationEl = document.querySelector('[data-hook="job-location"]');
    const location = locationEl?.textContent?.trim();
    if (locationEl && location) {
      animateParserScan(locationEl, 'Location', scanDelay);
      scanDelay += 300;
    }
    
    // Extract salary
    const salaryEl = document.querySelector('[data-hook="salary-range"]');
    const salary = parseSalary(salaryEl?.textContent);
    if (salaryEl && salary) {
      animateParserScan(salaryEl, 'Salary', scanDelay);
      scanDelay += 300;
    }
    
    const descriptionEl = document.querySelector('[data-hook="job-description"]') || document.querySelector('main');
    
    if (jobTitle) {
      const data = {
        job_title: jobTitle,
        location: location || 'United States',
        salary: salary,
        years_exp: 0, // Handshake targets students
        source: 'handshake',
        url: window.location.href
      };
      
      console.log('✅ PayFair: Successfully detected Handshake job data:', data);
      
      if (descriptionEl?.textContent) annotateWithWolfram(descriptionEl.textContent, descriptionEl);
      return data;
    } else {
      console.warn('❌ PayFair: No job title found on Handshake page');
      return null;
    }
    
  } catch (error) {
    console.error('PayFair: Error extracting Handshake data:', error);
  }
  
  return null;
}

async function annotateWithWolfram(text, el) {
  const url = await getWolframExtractUrl();
  if (!url) {
    console.log('PayFair: Wolfram extract URL not available');
    return;
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: text, task: 'extract_salary_signals' })
    });
    if (!res.ok) {
      console.warn(`PayFair: Wolfram extraction failed: ${res.status}`);
      return;
    }
    const payload = await res.json();
    const phrases = payload?.phrases || [];
    if (phrases.length > 0) {
      highlightMatches(el, phrases.slice(0, 5));
    }
  } catch (err) {
    console.warn('PayFair: Wolfram annotation failed', err.message);
  }
}

function parseSalary(text) {
  // Same logic as LinkedIn
  if (!text) return null;
  const match = text.match(/\$?([\d,]+)k?/i);
  if (match) {
    let amount = parseInt(match[1].replace(/,/g, ''));
    if (text.toLowerCase().includes('k') && amount < 1000) {
      amount *= 1000;
    }
    return amount;
  }
  return null;
}

// Listen for popup requests
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_JOB_DATA') {
    const data = extractHandshakeJobData();
    sendResponse({ data });
  }
  if (request.type === 'PING') {
    const data = extractHandshakeJobData();
    sendResponse({
      ok: true,
      url: location.href,
      hasData: !!data,
      fields: data ? Object.keys(data) : [],
      highlighted: !!document.getElementById('payfair-highlight-style')
    });
  }
  return true;
});

// Auto-detect on load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', extractHandshakeJobData);
} else {
  extractHandshakeJobData();
}