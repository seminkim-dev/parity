# Testing the Complete Pipeline

## How to Debug "Analyze Page" Button

### Step 1: Reload Extension
1. Go to `chrome://extensions/`
2. Find "PayFair Analyzer"
3. Click the refresh icon (⟲)
4. **Important**: Also reload the LinkedIn/Handshake page

### Step 2: Open Console & Navigate
1. Go to any LinkedIn job posting (URL must contain `/jobs/view/`)
2. Open browser console (F12 or Cmd+Option+I)
3. Open the PayFair extension popup
4. Click "Analyze Page" button

### Step 3: Watch Console Logs

You should see this sequence:

```
🔵 PayFair: ANALYZE PAGE button clicked
🔵 PayFair: Active tab URL: https://www.linkedin.com/jobs/view/...
🔵 PayFair: Is job page? true
🔵 PayFair: Sending GET_JOB_DATA message to tab 12345
```

**If you don't see these**: Button click handler isn't working. Check popup.js loaded.

Then in the **page console** (not popup console):

```
PayFair: Found title element: <h1 class="jobs-unified-top-card__job-title">...</h1>
PayFair: Extracted job title: "Software Engineer"
✅ PayFair: Successfully detected job data: {job_title: "Software Engineer", location: "San Francisco", ...}
```

**If you see "❌ No job title found"**: LinkedIn changed their HTML. Need to update selectors.

Back in **popup console**:

```
🔵 PayFair: GET_JOB_DATA response: {data: {job_title: "Software Engineer", ...}}
✅ PayFair: Job data received from content script: {job_title: "Software Engineer", ...}
🔵 PayFair: Starting analysis with data: {...}
🔵 PayFair: Sending ANALYZE_JOB message to service worker
```

Then in **service worker console** (go to `chrome://extensions/` → PayFair → "service worker" link):

```
🔵 Service Worker: Received message: ANALYZE_JOB
🔵 Service Worker: Starting job analysis with data: {...}
🔵 Service Worker: handleAnalysis called with: {...}
🔵 Service Worker: Calling Flask API at http://localhost:5001/api/payfair
🔵 Service Worker: Request body: {job_title: "Software Engineer", ...}
🔵 Service Worker: Flask response status: 200
✅ Service Worker: Flask returned result: {success: true, male_salary: 120000, ...}
```

**If you see status 404 or 500**: Backend issue. Check Flask is running:
```bash
curl http://localhost:5001/api/health
```

Finally back in **popup console**:

```
🔵 PayFair: Service worker response: {success: true, result: {...}}
✅ PayFair: Analysis successful: {...}
```

## Common Failure Points

### ❌ "Content script not loaded"
**Console shows**: `🔴 PayFair: GET_JOB_DATA error: Could not establish connection`

**Fix**:
1. Reload extension in `chrome://extensions/`
2. Reload the LinkedIn page
3. Try again

### ❌ "No job title found on page"
**Console shows**: `❌ PayFair: No job title found on page`

**Fix**: LinkedIn changed their HTML. Inspect the page to find new selectors:
1. Right-click job title → "Inspect"
2. Find the class name (e.g., `.job-title-xyz`)
3. Update `linkedin.js` line ~190 with new selector

### ❌ "API error: 404"
**Console shows**: `🔴 Service Worker: Flask response status: 404`

**Fix**: Backend couldn't find job title in database. Check:
```bash
# Test backend directly
curl -X POST http://localhost:5001/api/payfair \
  -H "Content-Type: application/json" \
  -d '{"job_title": "Software Engineer"}'
```

Should return 200 with data. If 404, the 4-tier system isn't working.

### ❌ "Failed to fetch"
**Console shows**: `🔴 Service Worker: Analysis failed: Failed to fetch`

**Fix**: Backend not running. Start it:
```bash
cd /Users/seminkim/Desktop/parity/backend
/Users/seminkim/Desktop/parity/venv/bin/python app.py
```

## Pipeline Summary

```
BUTTON CLICK
    ↓
popup.js: runPageAnalysis()
    ↓ chrome.tabs.sendMessage({type: 'GET_JOB_DATA'})
    ↓
linkedin.js: extractLinkedInJobData()
    - CSS selectors: .jobs-unified-top-card__job-title
    - Returns: {job_title, location, salary, years_exp}
    ↓
popup.js: analyzeJob(data)
    ↓ chrome.runtime.sendMessage({type: 'ANALYZE_JOB'})
    ↓
service-worker.js: handleAnalysis(data)
    ↓ fetch(http://localhost:5001/api/payfair)
    ↓
Flask app.py: /api/payfair
    ↓
payfair_analyzer.py: analyze_pay_gap()
    - Tier 1: Baseline database
    - Tier 2: Wolfram|Alpha API
    - Tier 3: Similar role estimation
    - Tier 4: National average
    ↓ Returns salary data
    ↓
service-worker.js: returns result
    ↓
popup.js: displayResults(result)
    - Shows salary gap, confidence score, etc.
```

## Quick Test Commands

```bash
# 1. Check backend is running
curl http://localhost:5001/api/health

# 2. Test backend with known job
curl -X POST http://localhost:5001/api/payfair \
  -H "Content-Type: application/json" \
  -d '{"job_title": "Software Engineer"}' | python3 -m json.tool

# 3. Test backend with unknown job (should use estimation)
curl -X POST http://localhost:5001/api/payfair \
  -H "Content-Type: application/json" \
  -d '{"job_title": "UX Designer"}' | python3 -m json.tool

# 4. Restart backend if needed
pkill -f "app.py"
cd /Users/seminkim/Desktop/parity/backend
/Users/seminkim/Desktop/parity/venv/bin/python app.py &
```
