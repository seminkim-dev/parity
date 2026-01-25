# PayFair Extension - Test Mode Guide

## Quick Start

### Step 1: Enable Test Mode
The extension has **TEST_MODE enabled by default**. This means:
- No network calls needed
- Uses fallback sample data
- UI/UX testing without backend dependency
- Perfect for development and demoing

### Step 2: Test the Extension

1. **Open Chrome**
2. **Go to `chrome://extensions`**
3. **Find "PayFair" extension → Click reload icon**
4. **Click the PayFair extension icon** in your toolbar
5. **See the popup with test data automatically loaded!**

### Step 3: Click "📊 Test Mode" Button
- Manually trigger test data display
- Verify all metrics show correctly
- Check formatting of currency values
- Review negotiation tips

---

## What Test Data Shows

The popup displays metrics in a professional, easy-to-understand format:

```
💰 PayFair
Gender Pay Equity Analysis
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Software Engineer
📍 California

Female Salary    │  Male Salary
$150,000         │  $180,000

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Annual Gap              $30,000 (16.7%)
Per Dollar              $0.83
Monthly Loss            $2,500
Lifetime Impact         $1,200,000

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

💡 Take Action
Target Salary      $180,000
Increase Needed    20% raise

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

💡 Negotiation Tips
• Document your achievements and quantifiable impact
• Research market benchmarks for Software Engineer roles
• Practice negotiation scripts before the conversation
• Ask for total compensation, not just base salary
• Request everything in writing once agreed
```

---

## Switching to Real API Mode

When you want to test with real backend data:

### Edit `/extension/popup/popup.js`

Find this line (around line 4):
```javascript
const TEST_MODE = true;
```

Change to:
```javascript
const TEST_MODE = false;
```

Then reload the extension.

**Now the extension will:**
- ✅ Extract job data from LinkedIn/Handshake pages
- ✅ Call backend API for salary analysis
- ✅ Fetch Wolfram NLP tips
- ✅ Display real analysis results

---

## API Endpoints Being Called (When TEST_MODE = false)

1. **Content Script** (linkedin.js) → Extracts job data from page
2. **Service Worker** → Sends `ANALYZE_JOB` to backend
3. **Backend** → `POST /api/payfair` → Full analysis
4. **Backend** → `POST /api/wolfram/tips` → Negotiation tips
5. **Popup** → Displays all results beautifully

---

## Testing Checklist

- [ ] Extension loads without errors
- [ ] Test Mode button appears
- [ ] Clicking "Test Mode" shows metrics
- [ ] All currency values are formatted ($XX,XXX)
- [ ] Percentages show correctly (16.7%)
- [ ] Tips appear in bullet points
- [ ] "Open PayFair website" button works
- [ ] No console errors in popup

---

## Common Issues & Fixes

### Issue: Popup is blank
**Fix:** Click the "📊 Test Mode" button to load sample data

### Issue: Fields show "N/A"
**Fix:** This is normal in test mode - just sample data loading

### Issue: Want to test real API
**Fix:** Set `TEST_MODE = false` in popup.js and reload extension

### Issue: Can't find the extension button
**Fix:** Go to chrome://extensions, find PayFair, click enable

---

## What Happens Behind the Scenes

### Test Mode (Current)
```
User Opens Popup
    ↓
Fallback Data Loaded
    ↓
displayResults() called
    ↓
Metrics appear beautifully formatted
```

### Real Mode (TEST_MODE = false)
```
User Opens Popup on LinkedIn Job Page
    ↓
Content Script extracts job title, location, salary
    ↓
Service Worker sends data to backend
    ↓
Backend analyzes with Wolfram|Alpha data
    ↓
Wolfram tips generated
    ↓
Popup displays all metrics + tips
```

---

## Next Steps

1. ✅ Verify test mode shows metrics correctly
2. ⏭️ Test with real LinkedIn/Handshake pages
3. ⏭️ Switch TEST_MODE = false
4. ⏭️ Verify backend calls work
5. ⏭️ Refine UI based on real data

---

## Files Modified for Test Mode

- `/extension/popup/popup.js` - Added TEST_MODE flag and FALLBACK_DATA
- `/extension/popup/popup.html` - Added "📊 Test Mode" button
- `/backend/app.py` - Added `/api/wolfram/extract` and `/api/wolfram/tips` endpoints
- `/extension/background/service-worker.js` - Updated to use new endpoints
- `/extension/content/linkedin.js` - Updated to use extraction endpoint
- `/extension/content/handshake.js` - Updated to use extraction endpoint

---

## Ready to Go! 🚀

Your PayFair extension is ready for testing. Start with test mode, then switch to real API mode to see full functionality.
