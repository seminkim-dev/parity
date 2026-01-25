// LinkedIn job posting detector
console.log('PayFair: LinkedIn content script loaded');

let detectedJobData = null;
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

// Inject minimal highlight styles once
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

// Clean and normalize job title
function cleanJobTitle(rawTitle) {
  if (!rawTitle) return null;
  
  let cleaned = rawTitle.trim();
  
  // Remove parenthetical metadata common in LinkedIn titles
  // e.g., "(Summer 2026, In Person- LA)" or "(Remote)"
  cleaned = cleaned.replace(/\([^)]*\)/g, '').trim();
  
  // Remove common suffixes after hyphens/dashes that are location/time metadata
  // e.g., "- LA" or "- Summer 2026"
  cleaned = cleaned.replace(/[-–—]\s*(Summer|Fall|Winter|Spring)\s+\d{4}.*$/i, '').trim();
  cleaned = cleaned.replace(/[-–—]\s*(Remote|Hybrid|On-site|In Person).*$/i, '').trim();
  cleaned = cleaned.replace(/[-–—]\s*[A-Z]{2}$/i, '').trim(); // Remove state codes
  
  // Remove job ID/reference numbers
  cleaned = cleaned.replace(/\s*[#]\s*\d+\s*$/i, '').trim();
  cleaned = cleaned.replace(/\s*Job\s*ID:?\s*\d+\s*$/i, '').trim();
  
  // Remove extra whitespace
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  
  // If cleaning removed everything, return original
  if (cleaned.length < 5) return rawTitle.trim();
  
  console.log(`PayFair: Cleaned job title: "${rawTitle}" → "${cleaned}"`);
  return cleaned;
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

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'GET_JOB_DATA') {
    if (detectedJobData) {
      sendResponse({ data: detectedJobData });
    } else {
      // Try to detect job data on current page
      const jobData = extractLinkedInJobData();
      sendResponse({ data: jobData });
    }
  }
  if (request.type === 'PING') {
    const jobData = detectedJobData || extractLinkedInJobData();
    sendResponse({
      ok: true,
      url: location.href,
      hasData: !!jobData,
      fields: jobData ? Object.keys(jobData) : [],
      highlighted: !!document.getElementById('payfair-highlight-style')
    });
  }
  return true;
});

// Extract job data from LinkedIn page
function extractLinkedInJobData() {
  try {
    // Check if we're on a job posting page
    const isJobPage = window.location.href.includes('/jobs/view/') ||
                      document.querySelector('.jobs-unified-top-card');
    
    if (!isJobPage) {
      return null;
    }
    
    // Start scanner animation
    startScannerAnimation();
    let scanDelay = 200;
    
    // Extract job title - LinkedIn 2026 format uses various selectors
    // Try specific selectors first, then fall back to broader searches
    let titleEl = document.querySelector('[data-job-title], .jobs-unified-top-card__job-title, .job-details-jobs-unified-top-card__job-title, h1.t-24, h1[class*="job-title"], h1[class*="top-card"]');
    
    // If still not found, intelligently score all h1 elements
    if (!titleEl) {
      const allH1s = Array.from(document.querySelectorAll('h1'));
      const scoredElements = allH1s.map(h1 => {
        const text = h1.textContent?.trim();
        if (!text || text.length < 10 || text.length > 200) return { el: h1, score: -10000, text };
        
        let score = 100; // base score
        const lowerText = text.toLowerCase();
        
        // BLOCKED: Definite false positives - must fail entire check
        if (lowerText.includes('linkedin') || lowerText.includes('use ai') || 
            lowerText.includes('sign in') || lowerText.includes('join now') ||
            lowerText.includes('get started') || /^(apply|save|share|report)$/i.test(text) ||
            lowerText.includes('assess how') || lowerText.includes('company updates')) {
          return { el: h1, score: -10000, text };
        }
        
        // Check if inside disqualifying containers
        if (h1.closest('button') || h1.closest('a[role="button"]') || h1.closest('nav')) {
          return { el: h1, score: -10000, text };
        }
        
        // Visibility check: must be in viewport or near viewport
        const rect = h1.getBoundingClientRect();
        const isVisible = rect.height > 0 && rect.width > 0;
        const isNearTop = rect.top + window.scrollY < window.innerHeight * 3;
        if (!isVisible || !isNearTop) {
          return { el: h1, score: -5000, text };
        }
        
        // Positive: Job title keywords
        const jobKeywords = ['engineer', 'developer', 'manager', 'analyst', 'designer', 
                             'intern', 'specialist', 'coordinator', 'architect', 'lead',
                             'senior', 'junior', 'director', 'officer', 'administrator',
                             'scientist', 'technician', 'consultant', 'associate'];
        const keywordMatches = jobKeywords.filter(kw => lowerText.includes(kw)).length;
        score += keywordMatches * 50;
        
        // Text length - optimal range is 15-100 chars
        if (text.length < 15) score -= 50;
        if (text.length > 100) score -= 30;
        if (text.length >= 15 && text.length <= 100) score += 50;
        
        // Class hints
        const className = h1.className.toLowerCase();
        if (className.includes('job') || className.includes('title') || className.includes('position')) score += 100;
        if (className.includes('top-card') || className.includes('job-title')) score += 150;
        
        // Position: closer to top = more likely
        const distFromTop = Math.abs(rect.top - 200); // ~200px is typical job title location
        score -= Math.min(distFromTop / 50, 100); // reduce by distance, capped
        
        return { el: h1, score, text };
      });
      
      scoredElements.sort((a, b) => b.score - a.score);
      console.log('PayFair: Scored job titles:', scoredElements.slice(0, 3).map(s => ({ text: s.text?.substring(0, 40), score: s.score })));
      
      const bestMatch = scoredElements[0];
      if (bestMatch && bestMatch.score > 0) {
        titleEl = bestMatch.el;
      }
    }
    
    // Final fallback: try page title/browser title as last resort
    if (!titleEl) {
      const pageTitle = document.title;
      if (pageTitle && pageTitle.includes(' - ') && !pageTitle.startsWith('LinkedIn')) {
        const extractedTitle = pageTitle.split(' - ')[0]?.trim();
        const cleanedPageTitle = cleanJobTitle(extractedTitle);
        if (cleanedPageTitle && cleanedPageTitle.length > 5) {
          console.log('PayFair: Using job title from browser title:', cleanedPageTitle);
          // Create a virtual element for tracking
          const span = document.createElement('span');
          span.textContent = cleanedPageTitle;
          titleEl = span;
        }
      }
    }
    
    const jobTitle = titleEl?.textContent?.trim();
    
    console.log('PayFair: Found title element:', titleEl);
    console.log('PayFair: Raw extracted job title:', jobTitle);
    
    // Clean the job title to remove metadata
    const cleanedJobTitle = cleanJobTitle(jobTitle);
    console.log('PayFair: Cleaned job title:', cleanedJobTitle);
    
    if (titleEl && cleanedJobTitle) {
      animateParserScan(titleEl, 'Job Title', scanDelay);
      scanDelay += 300;
    }
    
    // Extract location - try multiple selectors and patterns
    let locationEl = document.querySelector('[data-location], .jobs-unified-top-card__bullet, .jobs-unified-top-card__workplace-type, [class*="job-location"]');
    
    // Search for location in visible text areas
    if (!locationEl) {
      const spans = Array.from(document.querySelectorAll('span, div'));
      locationEl = spans.find(el => {
        const text = el.textContent?.trim();
        if (!text || text.length < 2 || text.length > 100) return false;
        // Match typical location patterns
        return /^[A-Z][a-z]+,?\s*[A-Z]{2}|^Remote$|^Hybrid$|^On-site$/i.test(text);
      });
    }
    
    // Fallback: look in any visible element with location keywords
    if (!locationEl) {
      const allText = Array.from(document.querySelectorAll('*'))
        .filter(el => el.offsetHeight > 0 && el.children.length === 0)
        .find(el => /Remote|Hybrid|On-site|United States|[A-Z]{2}(?:\s|,|$)/i.test(el.textContent?.trim()));
      locationEl = allText;
    }
    
    const location = locationEl?.textContent?.trim();
    
    console.log('PayFair: Found location element:', locationEl);
    console.log('PayFair: Extracted location:', location);
    if (locationEl && location) {
      animateParserScan(locationEl, 'Location', scanDelay);
      scanDelay += 300;
    }
    
    // Extract salary if available
    const salaryEl = document.querySelector('.jobs-unified-top-card__job-insight') ||
                     Array.from(document.querySelectorAll('.mt2')).find(el => 
                       el.textContent.includes('$') || el.textContent.includes('k')
                     );
    const salaryText = salaryEl?.textContent;
    const salary = parseSalary(salaryText);
    if (salaryEl && salary) {
      animateParserScan(salaryEl, 'Salary', scanDelay);
      scanDelay += 300;
    }
    
    // Extract years of experience from description
    const descriptionEl = document.querySelector('.jobs-description__content');
    const yearsExp = extractYearsExperience(descriptionEl?.textContent);
    if (yearsExp > 0 && descriptionEl) {
      animateParserScan(descriptionEl, 'Experience Required', scanDelay);
      scanDelay += 300;
    }
    
    if (cleanedJobTitle) {
      const data = {
        job_title: cleanedJobTitle,
        location: location || 'United States',
        salary: salary,
        years_exp: yearsExp,
        source: 'linkedin',
        url: window.location.href
      };
      
      detectedJobData = data;
      console.log('✅ PayFair: Successfully detected job data:', data);
      
      // Ask Wolfram Language service to mark supporting phrases (best-effort)
      if (descriptionEl?.textContent) {
        annotateWithWolfram(descriptionEl.textContent);
      }
      
      // Show indicator badge
      showDetectionBadge();
      
      return data;
    } else {
      // Fallback: Try to extract from page title (document.title)
      // LinkedIn format: "Job Title - Company Name | LinkedIn"
      const pageTitle = document.title;
      console.log('PayFair: No title element found, trying page title:', pageTitle);
      
      if (pageTitle && pageTitle.includes(' - ') && !pageTitle.startsWith('LinkedIn')) {
        const extractedTitle = pageTitle.split(' - ')[0]?.trim();
        const cleanedPageTitle = cleanJobTitle(extractedTitle);
        
        if (cleanedPageTitle && cleanedPageTitle.length > 5) {
          console.log('✅ PayFair: Extracted job title from page title:', cleanedPageTitle);
          
          const data = {
            job_title: cleanedPageTitle,
            location: location || 'United States',
            salary: salary,
            years_exp: yearsExp,
            source: 'linkedin',
            url: window.location.href,
            extracted_from: 'page_title'
          };
          
          detectedJobData = data;
          showDetectionBadge();
          
          return data;
        }
      }
      
      console.warn('❌ PayFair: No job title found on page');
      return null;
    }
    
  } catch (error) {
    console.error('PayFair: Error extracting LinkedIn data:', error);
  }
  
  return null;
}

async function annotateWithWolfram(text) {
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
      const descriptionEl = document.querySelector('.jobs-description__content');
      if (descriptionEl) {
        highlightMatches(descriptionEl, phrases.slice(0, 5));
      }
    }
  } catch (err) {
    console.warn('PayFair: Wolfram annotation failed', err.message);
  }
}

// Parse salary from text
function parseSalary(text) {
  if (!text) return null;
  
  // Match patterns like "$120k", "$120,000", "120k"
  const match = text.match(/\$?([\d,]+)k?/i);
  if (match) {
    let amount = parseInt(match[1].replace(/,/g, ''));
    // If it looks like "120k", multiply by 1000
    if (text.toLowerCase().includes('k') && amount < 1000) {
      amount *= 1000;
    }
    return amount;
  }
  
  return null;
}

// Extract years of experience from text
function extractYearsExperience(text) {
  if (!text) return 0;
  
  // Look for patterns like "5+ years", "5-7 years"
  const match = text.match(/(\d+)[\+\-]?\s*years?/i);
  if (match) {
    return parseInt(match[1]);
  }
  
  return 0;
}

// Show visual indicator that PayFair detected job
function showDetectionBadge() {
  // Avoid duplicates
  if (document.getElementById('payfair-badge')) return;
  
  const badge = document.createElement('div');
  badge.id = 'payfair-badge';
  badge.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 12px 20px;
    border-radius: 25px;
    box-shadow: 0 4px 15px rgba(0,0,0,0.2);
    cursor: pointer;
    z-index: 10000;
    font-family: -apple-system, sans-serif;
    font-size: 14px;
    font-weight: 600;
    transition: transform 0.2s;
  `;
  badge.textContent = '💰 Analyze with PayFair';
  
  badge.addEventListener('mouseenter', () => {
    badge.style.transform = 'scale(1.05)';
  });
  
  badge.addEventListener('mouseleave', () => {
    badge.style.transform = 'scale(1)';
  });
  
  badge.addEventListener('click', () => {
    // Open extension popup
    chrome.runtime.sendMessage({ type: 'OPEN_POPUP' });
  });
  
  document.body.appendChild(badge);
  
  // Auto-hide after 5 seconds
  setTimeout(() => {
    badge.style.opacity = '0.7';
  }, 5000);
}

// Auto-detect on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', extractLinkedInJobData);
} else {
  extractLinkedInJobData();
}

// Re-detect on URL changes (LinkedIn is SPA)
let lastUrl = location.href;
new MutationObserver(() => {
  const url = location.href;
  if (url !== lastUrl) {
    lastUrl = url;
    detectedJobData = null; // Reset cache
    setTimeout(extractLinkedInJobData, 1000); // Wait for page to load
  }
}).observe(document, { subtree: true, childList: true });