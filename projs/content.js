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

// Extract text content from the page (READ-ONLY, doesn't modify the page)
function extractPageContent() {
  // Create a temporary clone to extract text without modifying the page
  const clone = document.cloneNode(true);
  
  // Remove script and style elements from the CLONE only
  const scripts = clone.querySelectorAll('script, style, noscript, iframe, embed, object');
  scripts.forEach(el => el.remove());
  
  // Get main content areas from the clone
  const mainContent = clone.querySelector('main, article, [role="main"], .content, #content');
  const content = mainContent ? mainContent.innerText : clone.body.innerText;
  
  // Clean up the content
  sessionData.content = content
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 50000); // Limit content size
  
  // Only log in development (remove in production)
  if (chrome.runtime.getManifest().version === '1.0.0') {
    console.log('Content extracted:', sessionData.content.substring(0, 100) + '...');
  }
}

// Listen for video transcripts (common patterns)
function listenForTranscripts() {
  // Extract transcripts from various sources
  extractGoogleMeetTranscripts();
  extractVideoTranscripts();
  extractAudioTranscripts();
  extractTextTracks();
  extractYouTubeTranscripts();
  extractCommonTranscriptContainers();
  
  // Monitor for dynamically loaded transcripts
  observeTranscripts();
  
  // Monitor page changes (for SPAs)
  observePageChanges();
  
  // Periodic transcript update
  setInterval(() => {
    extractGoogleMeetTranscripts();
    extractVideoTranscripts();
    extractAudioTranscripts();
    extractTextTracks();
    extractYouTubeTranscripts();
    extractCommonTranscriptContainers();
    if (sessionData.transcript.trim().length > 0) {
      updateSessionData();
    }
  }, 5000); // Update every 5 seconds
}

// Detect if current page is Google Meet
function isGoogleMeet() {
  return /(^|\.)meet\.google\./.test(location.hostname);
}

// Extract Google Meet captions/transcripts (live captions and transcript panel)
function extractGoogleMeetTranscripts() {
  if (!isGoogleMeet()) return;

  try {
    const seenTexts = new Set();
    
    // Comprehensive extraction similar to real-time version
    const allElements = document.querySelectorAll('div, span, p');
    
    allElements.forEach(el => {
      try {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        
        if (style.display === 'none' || style.visibility === 'hidden') return;
        if (rect.width === 0 && rect.height === 0) return;
        
        const text = (el.innerText || el.textContent || '').trim();
        
        // Captions are typically 10-300 chars, spoken text
        if (text.length > 10 && text.length < 500) {
          // Simple UI filtering
          const uiKeywords = ['mute', 'unmute', 'camera', 'turn on', 'turn off'];
          if (uiKeywords.some(kw => text.toLowerCase().includes(kw) && text.length < 20)) return;
          
          // Check if it looks like spoken text
          const words = text.split(/\s+/);
          if (words.length >= 3) {
            const textHash = text.substring(0, 100).toLowerCase();
            if (!seenTexts.has(textHash)) {
              seenTexts.add(textHash);
              if (!sessionData.transcript.includes(text.substring(0, 50))) {
                sessionData.transcript += ' ' + text;
              }
            }
          }
        }
      } catch (e) {
        // Skip
      }
    });
    
    // Also check aria-live regions
    document.querySelectorAll('[aria-live], [role="status"]').forEach(el => {
      try {
        const text = (el.innerText || el.textContent || '').trim();
        if (text.length > 10) {
          const textHash = text.substring(0, 100).toLowerCase();
          if (!seenTexts.has(textHash)) {
            seenTexts.add(textHash);
            if (!sessionData.transcript.includes(text.substring(0, 50))) {
              sessionData.transcript += ' ' + text;
            }
          }
        }
      } catch (e) {}
    });
    
  } catch (e) {
    console.error('Error in extractGoogleMeetTranscripts:', e);
  }
}

// Extract transcripts from video elements with text tracks
function extractVideoTranscripts() {
  const videos = document.querySelectorAll('video');
  videos.forEach(video => {
    if (video.textTracks && video.textTracks.length > 0) {
      for (let i = 0; i < video.textTracks.length; i++) {
        const track = video.textTracks[i];
        if (track.kind === 'subtitles' || track.kind === 'captions') {
          if (track.cues) {
            for (let j = 0; j < track.cues.length; j++) {
              const cue = track.cues[j];
              if (cue.text) {
                sessionData.transcript += ' ' + cue.text;
              }
            }
          }
        }
      }
    }
  });
}

// Extract transcripts from audio elements
function extractAudioTranscripts() {
  const audios = document.querySelectorAll('audio');
  audios.forEach(audio => {
    if (audio.textTracks && audio.textTracks.length > 0) {
      for (let i = 0; i < audio.textTracks.length; i++) {
        const track = audio.textTracks[i];
        if (track.kind === 'subtitles' || track.kind === 'captions') {
          if (track.cues) {
            for (let j = 0; j < track.cues.length; j++) {
              const cue = track.cues[j];
              if (cue.text) {
                sessionData.transcript += ' ' + cue.text;
              }
            }
          }
        }
      }
    }
  });
}

// Extract text tracks from media elements
function extractTextTracks() {
  const tracks = document.querySelectorAll('track[kind="subtitles"], track[kind="captions"]');
  tracks.forEach(track => {
    if (track.textContent) {
      sessionData.transcript += ' ' + track.textContent;
    }
  });
}

// Extract YouTube transcripts (if available in page)
function extractYouTubeTranscripts() {
  // YouTube transcript container patterns
  const youtubeSelectors = [
    '[class*="ytp-caption-window-container"]',
    '[class*="caption-window"]',
    '[id*="caption"]',
    '[class*="transcript"]',
    '[data-transcript]',
    '.ytp-caption-segment',
    '.caption-text'
  ];
  
  youtubeSelectors.forEach(selector => {
    const elements = document.querySelectorAll(selector);
    elements.forEach(el => {
      const text = el.innerText || el.textContent;
      if (text && text.trim().length > 10) {
        sessionData.transcript += ' ' + text;
      }
    });
  });
  
  // Try to access YouTube player API if available
  if (window.ytplayer && window.ytplayer.config && window.ytplayer.config.args) {
    const args = window.ytplayer.config.args;
    if (args.caption_tracks) {
      // YouTube captions data might be available
      console.log('YouTube captions detected');
    }
  }
}

// Extract from common transcript container patterns
function extractCommonTranscriptContainers() {
  const transcriptSelectors = [
    '[class*="transcript"]',
    '[id*="transcript"]',
    '[class*="caption"]',
    '[id*="caption"]',
    '[class*="subtitle"]',
    '[id*="subtitle"]',
    '[data-transcript]',
    '[data-caption]',
    '.transcript-content',
    '.caption-text',
    '.subtitle-text',
    '[role="caption"]',
    '[aria-label*="caption"]',
    '[aria-label*="transcript"]'
  ];
  
  transcriptSelectors.forEach(selector => {
    try {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        // Skip if element is hidden or too small
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return;
        }
        
        const text = el.innerText || el.textContent;
        if (text && text.trim().length > 20) {
          // Avoid duplicates by checking if text is already in transcript
          if (!sessionData.transcript.includes(text.substring(0, 50))) {
            sessionData.transcript += ' ' + text.trim();
          }
        }
      });
    } catch (e) {
      // Ignore selector errors
    }
  });
}

// Observe transcript containers for dynamic content
function observeTranscripts() {
  const observer = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === 1) { // Element node
          // Special handling for Google Meet live captions
          if (isGoogleMeet()) {
            try {
              const liveNode = node.matches?.('[aria-live], [role="status"]') ? node : node.querySelector?.('[aria-live], [role="status"]');
              if (liveNode) {
                const text = liveNode.innerText || liveNode.textContent;
                if (text && text.trim().length > 5) {
                  const chunk = text.trim();
                  if (!sessionData.transcript.includes(chunk.substring(0, 50))) {
                    sessionData.transcript += ' ' + chunk;
                    updateSessionData();
                  }
                }
              }
            } catch (e) {}
          }
          // Check if this node or its children contain transcripts
          const transcriptSelectors = [
            '[class*="transcript"]',
            '[class*="caption"]',
            '[id*="transcript"]',
            '[id*="caption"]',
            '[data-transcript]'
          ];
          
          transcriptSelectors.forEach(selector => {
            const transcript = node.matches?.(selector) ? node : node.querySelector?.(selector);
            if (transcript) {
              const text = transcript.innerText || transcript.textContent;
              if (text && text.trim().length > 10) {
                if (!sessionData.transcript.includes(text.substring(0, 50))) {
                  sessionData.transcript += ' ' + text.trim();
                  updateSessionData();
                }
              }
            }
          });
        }
      });
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true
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
  extractPageContent();
  
  // Clean and limit transcript
  if (sessionData.transcript) {
    sessionData.transcript = sessionData.transcript
      .replace(/\s+/g, ' ')
      .replace(/\n+/g, ' ')
      .trim()
      .substring(0, 100000); // Limit transcript size (larger than content)
  }
  
  chrome.runtime.sendMessage({
    action: 'saveSessionData',
    data: sessionData
  });
}

// Get current content in real-time (no storage)
function getCurrentContent() {
  const isMeet = isGoogleMeet();
  console.log('🔍 [GETTING CURRENT CONTENT]');
  console.log('Is Google Meet:', isMeet);
  
  const clone = document.cloneNode(true);
  const scripts = clone.querySelectorAll('script, style, noscript, iframe, embed, object');
  scripts.forEach(el => el.remove());
  
  const mainContent = clone.querySelector('main, article, [role="main"], .content, #content');
  const content = mainContent ? mainContent.innerText : clone.body.innerText;
  
  // Extract transcripts - prioritize Google Meet
  let transcript = '';
  
  if (isMeet) {
    // Google Meet specific extraction
    console.log('🎤 Extracting Google Meet transcript...');
    transcript = extractGoogleMeetTranscriptsRealTime();
    console.log('✅ Google Meet transcript extracted');
    console.log('📝 Full transcript:', transcript);
    console.log('📏 Transcript length:', transcript.length);
  }
  
  // If no Meet transcript or not on Meet, try other sources
  if (!transcript || transcript.trim().length < 50) {
    // Extract from video/audio text tracks
    document.querySelectorAll('video, audio').forEach(media => {
      if (media.textTracks && media.textTracks.length > 0) {
        for (let i = 0; i < media.textTracks.length; i++) {
          const track = media.textTracks[i];
          if (track.kind === 'subtitles' || track.kind === 'captions') {
            if (track.cues) {
              for (let j = 0; j < track.cues.length; j++) {
                const cue = track.cues[j];
                if (cue.text) {
                  transcript += ' ' + cue.text;
                }
              }
            }
          }
        }
      }
    });
    
    // Extract from transcript containers (generic)
    const transcriptSelectors = [
      '[class*="transcript" i]', '[id*="transcript" i]',
      '[class*="caption" i]', '[id*="caption" i]',
      '[class*="subtitle" i]', '[data-transcript]',
      '.ytp-caption-segment', '.caption-text',
      '[aria-live="polite"]', '[aria-live="assertive"]',
      '[role="status"]', '[role="alert"]'
    ];
    
    transcriptSelectors.forEach(selector => {
      try {
        document.querySelectorAll(selector).forEach(el => {
          const style = window.getComputedStyle(el);
          if (style.display !== 'none' && style.visibility !== 'hidden') {
            const text = el.innerText || el.textContent;
            if (text && text.trim().length > 10) {
              transcript += ' ' + text.trim();
            }
          }
        });
      } catch (e) {}
    });
  }
  
  const result = {
    content: content.replace(/\s+/g, ' ').trim().substring(0, 50000),
    transcript: transcript.replace(/\s+/g, ' ').trim().substring(0, 100000)
  };
  
  console.log('📤 [RETURNING CONTENT]');
  console.log('Content length:', result.content.length);
  console.log('Transcript length:', result.transcript.length);
  console.log('Full transcript being returned:', result.transcript);
  
  return result;
}

// Extract Google Meet transcripts in real-time (optimized and aggressive)
function extractGoogleMeetTranscriptsRealTime() {
  let meetTranscript = '';
  const seenTexts = new Set();
  const capturedTexts = []; // For logging what we capture
  
  console.log('🎤 [EXTRACTING GOOGLE MEET TRANSCRIPT]');
  
  try {
    // Method 1: Look for actual caption/transcript containers first
    // Google Meet captions are usually in specific containers
    const captionSelectors = [
      '[aria-live="polite"]',
      '[aria-live="assertive"]',
      '[role="status"]',
      '[role="alert"]',
      '[class*="caption"]',
      '[class*="subtitle"]',
      '[class*="transcript"]',
      '[data-caption]',
      '[data-transcript]'
    ];
    
    captionSelectors.forEach(selector => {
      try {
        document.querySelectorAll(selector).forEach(el => {
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return;
          
          const text = (el.innerText || el.textContent || '').trim();
          if (text.length > 10 && text.length < 500) {
            // Check if it's actual speech (not UI)
            const uiKeywords = ['mute', 'unmute', 'camera', 'turn on', 'turn off', 'click', 'audio', 'video', 'adjust', 'adjusting', 'volume', 'microphone'];
            const isUI = uiKeywords.some(kw => text.toLowerCase().includes(kw) && text.length < 30);
            
            if (!isUI) {
              const textHash = text.substring(0, 100).toLowerCase();
              if (!seenTexts.has(textHash)) {
                seenTexts.add(textHash);
                meetTranscript += ' ' + text;
                capturedTexts.push(text);
                console.log('✅ Captured speech:', text.substring(0, 100));
              }
            } else {
              console.log('❌ Skipped UI element:', text.substring(0, 50));
            }
          }
        });
      } catch (e) {}
    });
    
    // Method 2: Comprehensive scan of all visible text elements
    // Google Meet captions can be in various structures
    const allTextElements = document.querySelectorAll('div, span, p, section, article');
    
    allTextElements.forEach(el => {
      try {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        
        // Skip hidden elements
        if (style.display === 'none' || style.visibility === 'hidden') return;
        if (style.opacity === '0') return;
        if (rect.width === 0 && rect.height === 0) return;
        
        // Get text - check both innerText and textContent
        const text = (el.innerText || el.textContent || '').trim();
        
        // Skip if too short or too long (captions are usually 10-200 chars)
        if (text.length < 10 || text.length > 500) return;
        
        // Skip UI elements - audio/video adjustment messages
        const uiKeywords = ['mute', 'unmute', 'camera', 'turn on', 'turn off', 'click', 'audio', 'video', 'adjust', 'adjusting', 'volume', 'microphone', 'speaker', 'sound'];
        const isUI = uiKeywords.some(keyword => {
          const lowerText = text.toLowerCase();
          return lowerText.includes(keyword) && (text.length < 30 || lowerText.includes('adjust') || lowerText.includes('volume'));
        });
        
        if (isUI) {
          console.log('❌ Skipped UI/audio/video message:', text.substring(0, 50));
          return;
        }
        
        // Skip if it has multiple line breaks (not captions)
        if ((text.match(/\n/g) || []).length > 2) return;
        
        // Basic validation - must have at least 3 words
        const words = text.split(/\s+/).filter(w => w.length > 0);
        if (words.length < 3) return;
        
        // Check if it looks like actual speech (has common words, not just UI)
        const hasCommonWords = text.match(/\b(I|you|we|they|he|she|it|this|that|the|a|an|is|are|was|were|have|has|do|does|did|will|would|can|could|what|how|why|when|where)\b/i);
        const hasPunctuation = /[.!?,:;]/.test(text);
        
        // If it doesn't look like speech and is short, skip it
        if (!hasCommonWords && !hasPunctuation && words.length < 5) {
          console.log('❌ Skipped non-speech:', text.substring(0, 50));
          return;
        }
        
        // Captions usually appear in bottom center area
        const isInCaptionArea = rect.top > window.innerHeight * 0.6;
        
        // Prioritize text in caption area, but also check elsewhere
        if (text.length > 0) {
          const textHash = text.substring(0, 100).toLowerCase();
          if (!seenTexts.has(textHash)) {
            seenTexts.add(textHash);
            meetTranscript += ' ' + text;
            capturedTexts.push(text);
            console.log('✅ Captured speech:', text.substring(0, 100));
          }
        }
      } catch (e) {
        // Skip this element
      }
    });
    
    // Method 3: Look for aria-live regions (common for live captions)
    const ariaLiveElements = document.querySelectorAll('[aria-live], [role="status"], [role="alert"]');
    ariaLiveElements.forEach(el => {
      try {
        const text = (el.innerText || el.textContent || '').trim();
        if (text.length > 10) {
          // Skip UI elements
          const uiKeywords = ['audio', 'video', 'adjust', 'volume', 'mute', 'unmute'];
          const isUI = uiKeywords.some(kw => text.toLowerCase().includes(kw) && text.length < 30);
          
          if (!isUI) {
            const textHash = text.substring(0, 100).toLowerCase();
            if (!seenTexts.has(textHash)) {
              seenTexts.add(textHash);
              meetTranscript += ' ' + text;
              capturedTexts.push(text);
              console.log('✅ Captured from aria-live:', text.substring(0, 100));
            }
          } else {
            console.log('❌ Skipped UI from aria-live:', text.substring(0, 50));
          }
        }
      } catch (e) {}
    });
    
    // Method 4: Look for elements with specific Google Meet patterns
    // Google Meet uses dynamic class names, so we look for patterns
    const meetSpecificSelectors = [
      '[jsname]', // Google Meet uses jsname attributes
      '[data-speaker-id]',
      '[data-participant-id]',
      '[class*="caption" i]',
      '[class*="subtitle" i]',
      '[class*="transcript" i]'
    ];
    
    meetSpecificSelectors.forEach(selector => {
      try {
        document.querySelectorAll(selector).forEach(el => {
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return;
          
          const text = (el.innerText || el.textContent || '').trim();
          if (text.length > 10 && text.length < 300) {
            // Skip UI elements
            const uiKeywords = ['audio', 'video', 'adjust', 'volume', 'mute', 'unmute'];
            const isUI = uiKeywords.some(kw => text.toLowerCase().includes(kw) && text.length < 30);
            
            if (!isUI) {
              const textHash = text.substring(0, 100).toLowerCase();
              if (!seenTexts.has(textHash)) {
                seenTexts.add(textHash);
                meetTranscript += ' ' + text;
                capturedTexts.push(text);
                console.log('✅ Captured from Meet selector:', text.substring(0, 100));
              }
            } else {
              console.log('❌ Skipped UI from Meet selector:', text.substring(0, 50));
            }
          }
        });
      } catch (e) {}
    });
    
    // Method 5: Check for WebVTT or caption track data (if accessible)
    document.querySelectorAll('video').forEach(video => {
      try {
        if (video.textTracks) {
          for (let i = 0; i < video.textTracks.length; i++) {
            const track = video.textTracks[i];
            if (track && track.cues) {
              for (let j = 0; j < track.cues.length; j++) {
                const cue = track.cues[j];
                if (cue && cue.text) {
                  const text = cue.text.trim();
                  if (text.length > 5) {
                    // Skip UI elements
                    const uiKeywords = ['audio', 'video', 'adjust', 'volume'];
                    const isUI = uiKeywords.some(kw => text.toLowerCase().includes(kw));
                    
                    if (!isUI) {
                      const textHash = text.substring(0, 100).toLowerCase();
                      if (!seenTexts.has(textHash)) {
                        seenTexts.add(textHash);
                        meetTranscript += ' ' + text;
                        capturedTexts.push(text);
                        console.log('✅ Captured from video track:', text.substring(0, 100));
                      }
                    } else {
                      console.log('❌ Skipped UI from video track:', text.substring(0, 50));
                    }
                  }
                }
              }
            }
          }
        }
      } catch (e) {}
    });
    
    // Log summary of what was captured
    console.log('📊 [EXTRACTION SUMMARY]');
    console.log('Total captured texts:', capturedTexts.length);
    console.log('Captured texts:', capturedTexts);
    console.log('Full transcript length:', meetTranscript.length);
    console.log('Full transcript preview:', meetTranscript.substring(0, 500));
    
  } catch (error) {
    console.error('Error extracting Google Meet transcript:', error);
  }
  
  return meetTranscript.trim();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  try {
    if (request.action === 'getCurrentContent') {
      const contentData = getCurrentContent();
      sendResponse(contentData);
      return true;
    } else if (request.action === 'getCurrentSessionData') {
      updateSessionData();
      sendResponse({ data: sessionData });
      return true;
    } else if (request.action === 'startRecording') {
      initializeSession();
      sendResponse({ success: true, sessionId: sessionData.id });
      return true;
    } else if (request.action === 'stopRecording') {
      updateSessionData();
      sendResponse({ success: true, sessionId: sessionData.id });
      return true;
    }
  } catch (error) {
    console.error('Error handling message:', error);
    sendResponse({ success: false, error: error.message });
    return true;
  }
  return false;
});

// Auto-initialize on page load (only if session is active)
// Don't auto-start - wait for user to click "Start Session" in popup
// This prevents the extension from running on every page automatically

// Remove auto-initialization - let user control when to start
// The extension will only extract content when explicitly started via popup

