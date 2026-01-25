// API Configuration
const API_BASE_URL = 'http://localhost:5001/api/payfair';
const WOLFRAM_EXTRACT_URL = 'http://localhost:5001/api/wolfram/extract';
const WOLFRAM_TIPS_URL = 'http://localhost:5001/api/wolfram/tips';

// Initialize on extension load
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ 
    wolframExtractUrl: WOLFRAM_EXTRACT_URL,
    wolframTipsUrl: WOLFRAM_TIPS_URL,
    settings: {
      autoDetect: true,
      showNotifications: true
    }
  });
  console.log('PayFair: Extension installed, Wolfram endpoints initialized');
  
  // Create context menu
  chrome.contextMenus.create({
    id: 'analyze-selection',
    title: 'Analyze with PayFair',
    contexts: ['selection']
  });
});

// Listen for messages from popup/content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('🔵 Service Worker: Received message:', request.type);
  
  if (request.type === 'ANALYZE_JOB') {
    console.log('🔵 Service Worker: Starting job analysis with data:', request.data);
    handleAnalysis(request.data)
      .then(result => {
        console.log('✅ Service Worker: Analysis complete:', result);
        sendResponse({ success: true, result });
      })
      .catch(error => {
        console.error('🔴 Service Worker: Analysis error:', error);
        sendResponse({ success: false, error: error.message });
      });
    return true;
  }
  
  if (request.type === 'GET_WOLFRAM_TIPS') {
    console.log('🔵 Service Worker: Getting Wolfram tips');
    getWolframTips(request.data)
      .then(tips => sendResponse({ success: true, tips }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }
});

// Context menu handler
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'analyze-selection') {
    const selectedText = info.selectionText;
    console.log('PayFair: Selected text:', selectedText);
    // TODO: Parse and analyze selected text
  }
});

// Main analysis function
async function handleAnalysis(data) {
  console.log('🔵 Service Worker: handleAnalysis called with:', data);
  
  try {
    // Call Flask API
    console.log(`🔵 Service Worker: Calling Flask API at ${API_BASE_URL}`);
    
    const requestBody = {
      job_title: data.job_title,
      years_experience: data.years_exp || data.years_experience || 0,
      location: data.location || 'United States',
      age: data.age || '',
      education: data.education || ''
    };
    
    console.log('🔵 Service Worker: Request body:', requestBody);
    
    const response = await fetch(API_BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    
    console.log(`🔵 Service Worker: Flask response status: ${response.status}`);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('🔴 Service Worker: API error response:', errorText);
      throw new Error(`API error: ${response.status} - ${errorText}`);
    }
    
    const result = await response.json();
    console.log('✅ Service Worker: Flask returned result:', result);
    
    // Enhance with Wolfram tips
    try {
      console.log('🔵 Service Worker: Fetching Wolfram tips');
      const tips = await getWolframTips({
        gap_percent: result.gap_percent,
        industry: result.industry,
        job_title: result.job_title
      });
      if (tips && tips.length) {
        result.wolfram_tips = tips;
        console.log('✅ Service Worker: Added Wolfram tips:', tips.length);
      }
    } catch (wolframError) {
      console.warn('⚠️ Service Worker: Wolfram tips failed:', wolframError);
      // Continue without tips
    }
    
    // Store in chrome.storage for later access
    if (result) {
      try {
        await chrome.storage.local.set({
          lastAnalysis: result,
          timestamp: Date.now()
        });
        console.log('✅ Service Worker: Stored analysis result in storage');
      } catch (storageError) {
        console.warn('⚠️ Service Worker: Failed to store analysis result:', storageError);
      }
    }
    
    return result;
    
  } catch (error) {
    console.error('🔴 Service Worker: Analysis failed:', error);
    throw error;
  }
}

// Wolfram tips integration
async function getWolframTips(data) {
  try {
    const stored = await chrome.storage.local.get('wolframTipsUrl');
    const url = stored?.wolframTipsUrl || WOLFRAM_TIPS_URL;
    
    if (!url) {
      console.warn('Wolfram tips URL not configured');
      return [];
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: JSON.stringify(data),
        task: 'negotiation_tips'
      })
    });
    
    if (!res.ok) {
      console.warn(`Wolfram tips error: ${res.status}`);
      return [];
    }
    
    const payload = await res.json();
    return payload?.tips || [];
    
  } catch (err) {
    console.error('Wolfram tips request failed:', err.message);
    return [];
  }
}