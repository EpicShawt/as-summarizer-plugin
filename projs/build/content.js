// Content script to capture session data from the current page

let sessionData = {
  id: null,
  url: window.location.href,
  title: document.title,
  timestamp: Date.now(),
  content: '',
  transcript: '',
  duration: 0,
  startTime: Date.now()
};

// Initialize session
function initializeSession() {
  sessionData.id = `session_${Date.now()}`;
  sessionData.startTime = Date.now();
  
  // Extract text content from the page
  extractPageContent();
  
  // Listen for video/audio transcripts if available
  listenForTranscripts();
  
  // Save initial session data
  chrome.runtime.sendMessage({
    action: 'saveSessionData',
    data: sessionData
  });
}

// Extract text content from the page
function extractPageContent() {
  // Remove script and style elements
  const scripts = document.querySelectorAll('script, style, noscript');
  scripts.forEach(el => el.remove());
  
  // Get main content areas
  const mainContent = document.querySelector('main, article, [role="main"], .content, #content');
  const content = mainContent ? mainContent.innerText : document.body.innerText;
  
  // Clean up the content
  sessionData.content = content
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 50000); // Limit content size
  
  console.log('Content extracted:', sessionData.content.substring(0, 100) + '...');
}

// Listen for video transcripts (common patterns)
function listenForTranscripts() {
  // Try to find video player transcripts
  const videoPlayers = document.querySelectorAll('video, iframe[src*="youtube"], iframe[src*="vimeo"]');
  
  if (videoPlayers.length > 0) {
    // Monitor for transcript containers
    observeTranscripts();
  }
  
  // Monitor page changes (for SPAs)
  observePageChanges();
}

// Observe transcript containers
function observeTranscripts() {
  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === 1) { // Element node
          // Look for common transcript class names
          const transcript = node.querySelector?.('[class*="transcript"], [class*="caption"], [id*="transcript"], [id*="caption"]');
          if (transcript) {
            sessionData.transcript += ' ' + transcript.innerText;
            updateSessionData();
          }
        }
      });
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

// Observe page changes for Single Page Applications
function observePageChanges() {
  let lastUrl = location.href;
  
  new MutationObserver(() => {
    const url = location.href;
    if (url !== lastUrl) {
      lastUrl = url;
      // Page changed, extract new content
      setTimeout(() => {
        extractPageContent();
        updateSessionData();
      }, 1000);
    }
  }).observe(document, { subtree: true, childList: true });
}

// Update session data periodically
function updateSessionData() {
  sessionData.duration = Math.floor((Date.now() - sessionData.startTime) / 1000);
  sessionData.content = extractPageContent();
  
  chrome.runtime.sendMessage({
    action: 'saveSessionData',
    data: sessionData
  });
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getCurrentSessionData') {
    updateSessionData();
    sendResponse({ data: sessionData });
  } else if (request.action === 'startRecording') {
    initializeSession();
    sendResponse({ success: true, sessionId: sessionData.id });
  } else if (request.action === 'stopRecording') {
    updateSessionData();
    sendResponse({ success: true, sessionId: sessionData.id });
  }
});

// Auto-initialize on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeSession);
} else {
  initializeSession();
}

// Update every 30 seconds
setInterval(updateSessionData, 30000);

