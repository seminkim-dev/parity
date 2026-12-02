# PayFair Extension Debugging Guide

## Issues Fixed (Jan 25, 2026)

### 1. LinkedIn Always Shows "Petroleum Engineer"
**Problem**: Job title extraction was failing, popup was falling back to page title parsing which grabbed wrong data.

**Fix**:
- Removed bad fallback logic that used `document.title.split(' at ')[0]`
- Improved LinkedIn selectors with multiple fallback options
- Added console logging to trace extraction: Look for `✅ PayFair: Successfully detected job data`

**How to Test**:
1. Open any LinkedIn job posting
2. Open browser console (F12)
3. Look for PayFair console logs showing what was extracted
4. Open extension popup - should show correct job title or error message

### 2. Handshake Not Working
**Problem**: Content script selectors might be outdated for current Handshake UI.

**Fix**:
- Added multiple selector fallbacks for title extraction
- Improved error logging

**How to Test**:
1. Open Handshake job posting
2. Check console for `✅ PayFair: Successfully detected Handshake job data`
3. If not working, inspect page HTML to find correct selectors

### 3. "Analyze Page" Button Broken
**Problem**: Button was trying to analyze non-job pages and falling back to bad page title parsing.

**Fix**:
- Shows clear error message: "Could not find job details on this page. Try refreshing or using manual entry."
- Only attempts analysis on LinkedIn/Handshake domains

## Debugging Steps

### Step 1: Check if Content Script is Loaded
Open console on LinkedIn/Handshake page and look for:
```
PayFair: LinkedIn content script loaded
```
or
```
PayFair: Handshake content script loaded
```

**If you don't see this**: Extension didn't inject. Check:
- Extension is enabled in `chrome://extensions/`
- Click the refresh icon on PayFair extension
- Reload the job posting page

### Step 2: Check Job Data Extraction
Look for these console logs:
```
PayFair: Found title element: <element>
PayFair: Extracted job title: "Software Engineer"
✅ PayFair: Successfully detected job data: {job_title: "...", location: "...", ...}
```

**If extraction fails**: Look for:
```
❌ PayFair: No job title found on page
```

This means selectors don't match. Inspect the page HTML to find correct selectors.

### Step 3: Check Backend Communication
Open extension popup, check console for:
```
Job data received from content script {job_title: "...", ...}
Sending job data to service worker...
Backend response: {success: true, ...}
```

**If API errors**: Check backend is running:
```bash
curl http://localhost:5001/api/health
```

### Step 4: Test Backend Directly
```bash
curl -X POST http://localhost:5001/api/payfair \
  -H "Content-Type: application/json" \
  -d '{"job_title": "Software Engineer", "location": "California"}'
```

Should return 200 with salary data.

## Common Issues

### "Petroleum Engineer" Always Shows Up
- This was the fallback job in old code
- **Fixed**: Removed bad fallback logic
- **Solution**: Reload extension in `chrome://extensions/`

### Extension Popup Shows "Could not find job details"
**Possible causes**:
1. Not on a LinkedIn/Handshake job posting page
2. LinkedIn UI changed (selectors outdated)
3. Content script didn't load

**Solutions**:
- Verify you're on a job posting URL (contains `/jobs/view/`)
- Check console for extraction logs
- Update selectors if LinkedIn UI changed

### Backend Returns 404
**Cause**: Job title not in database and Wolfram API failed.

**Solution**: 4-tier system should handle this with estimation.
Check `data_source` field in response:
- `"Baseline Database"` = exact match found
- `"Wolfram|Alpha"` = real-time API used
- `"Estimated from similar role"` = keyword matching
- `"Estimated from national average"` = broad fallback

### PDF Analysis Not Working
**Current Status**: PDF extraction is not yet implemented.

**Planned Fix**: Need to add PDF.js library to extract text from PDF job postings.

## Testing Checklist

- [ ] LinkedIn job posting: Title extracted correctly
- [ ] LinkedIn job posting: Popup shows correct salary data
- [ ] Handshake job posting: Title extracted correctly  
- [ ] Handshake job posting: Popup shows correct salary data
- [ ] Backend returns data for unknown jobs (estimation tier)
- [ ] Visual scanner animation plays
- [ ] Confidence score displays correctly
- [ ] Debug panel shows extracted data

## Quick Fix Commands

```bash
# Restart backend
cd /Users/seminkim/Desktop/parity/backend
/Users/seminkim/Desktop/parity/venv/bin/python app.py

# Test backend
curl http://localhost:5001/api/health

# Test specific job title
curl -X POST http://localhost:5001/api/payfair \
  -H "Content-Type: application/json" \
  -d '{"job_title": "UX Designer"}' | python3 -m json.tool

# Check extension in Chrome
# Go to: chrome://extensions/
# Find: PayFair Analyzer
# Click: Reload (⟲ icon)
```
