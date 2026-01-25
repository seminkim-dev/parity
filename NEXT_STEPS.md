# Next Steps to Test Visual Parser

## 1. Reload the Extension in Chrome

1. Go to `chrome://extensions`
2. Find "PayFair - Gender Pay Gap Analyzer"
3. Click the **reload button** (circular arrow icon)
4. Chrome will reload the extension with all your new changes

## 2. Navigate to a Job Posting

### LinkedIn:
- Go to `https://www.linkedin.com/jobs/view/[job-id]`
- Click on any job posting link
- Look for the job description page

### Handshake (for students):
- Go to `https://app.joinhandshake.com`
- Search for any job posting
- Open a posting details page

## 3. Watch the Animation

When you load the job posting page:

1. **Scanner Line** - A blue glowing line sweeps down the page (3 seconds)
2. **Pulsing Cursor** - Blue circle appears where data is found
3. **Toast Notification** - "✓ Found: Job Title" appears at top-right
4. **Yellow Highlight** - Data fields get highlighted with labels
5. **Badge Button** - "💰 Analyze with PayFair" appears at bottom-right

## 4. Open the Popup

Click the **PayFair icon** in Chrome toolbar (or the badge button on page) to open the popup:

- You'll see the **Confidence Score** (0-100% with emoji)
- Missing fields are listed (e.g., "ℹ️ Missing: Female Salary, Gap Data")
- Only found fields are displayed (no "N/A" placeholders)

## 5. Debug What Was Extracted

1. In the popup, click the **"Debug"** link at the bottom
2. See exactly what data was extracted from the page:
   - job_title: ✓ or missing
   - location: ✓ or missing
   - salary: ✓ or missing
   - years_exp: ✓ or missing
3. See which fields are missing in red

## 6. Check Browser Console Logs

Press **F12** to open DevTools on the job posting page:

1. Click **Console** tab
2. Look for messages starting with **"PayFair:"**
3. You'll see:
   - "PayFair: LinkedIn content script loaded"
   - "PayFair: Detected job data: { job_title: ..., location: ..., }"
   - Any errors or warnings

## What Should Happen

### ✅ Perfect Case (All data found)
- **Scanner** sweeps across page
- **4 cursors pulse**: Title → Location → Salary → Experience
- **4 notifications** show up: "✓ Found: Job Title", "✓ Found: Location", etc.
- **Yellow highlights** mark extracted fields on page
- **Popup shows**: ✅ 100% - High Confidence (no missing fields)
- **Debug panel shows**: All fields with values

### ⚠️ Partial Case (Some data missing)
- **Scanner** sweeps (shows checking is happening)
- **2-3 cursors pulse**: Only for fields found
- **2-3 notifications** show up
- **Some fields highlighted**, some not
- **Popup shows**: ⚠️ 60% - Moderate Confidence (some missing)
- **Debug panel shows**: Some fields null, some with values
- **Missing fields warning**: "ℹ️ Missing: Salary, Gap Data"

### ❌ No Data Case (Selectors don't match)
- **Scanner** sweeps but no cursor pulses
- **No notifications** appear
- **No highlights** on page
- **Popup shows**: Message to check Debug panel
- **Debug panel shows**: "No data detected on page"
- **Action**: Check browser console for errors, may need to update selectors

## Troubleshooting

### Issue: Extension doesn't load at all
- **Fix**: Go to `chrome://extensions`, enable "Developer Mode", reload extension

### Issue: Content script doesn't run on page
- **Fix**: Check if you're on a LinkedIn job posting or Handshake job page
- **Fix**: Run `chrome.runtime.reload()` in console if recently updated

### Issue: Selectors don't match new LinkedIn design
- **Problem**: LinkedIn updated their CSS classes
- **Fix**: Need to update selectors in `linkedin.js`
- **Check**: Use DevTools Inspector (Ctrl+Shift+C) to find current selectors

### Issue: API returns 404
- **Cause**: Backend isn't running
- **Fix**: Make sure Flask backend is running on http://localhost:5001
- **Check**: Run `curl http://localhost:5001/api/health` in terminal

### Issue: Debug panel shows job_title but popup says missing
- **Cause**: Backend `/api/payfair` endpoint may be failing
- **Fix**: Check Flask logs for errors
- **Check**: Run curl test with extracted data manually

## Quick Debug Command

Test backend connectivity from terminal:

```bash
# Check if backend is running
curl http://localhost:5001/api/health

# Test with sample data
curl -X POST http://localhost:5001/api/payfair \
  -H "Content-Type: application/json" \
  -d '{"job_title": "software_engineer", "location": "San Francisco, CA"}'
```

## Success Checklist

- [ ] Extension reloaded in Chrome
- [ ] Can see scanner animation on job page
- [ ] Can see highlighted fields with labels
- [ ] Popup opens when clicking icon or badge
- [ ] Confidence score displays with emoji and color
- [ ] Debug panel shows extracted data
- [ ] Missing fields are hidden (not shown as "N/A")
- [ ] Backend returns 200 OK for partial data

Once all checked, you'll have a fully functional visual parser! 🎉

