# AS's Summarizer - Internal Flow Documentation

## Overview

**AS's Summarizer** is a Chrome extension that provides real-time AI-powered summarization of web content and video transcripts. It captures content from web pages or Google Meet sessions and generates comprehensive summaries using Google's Gemini 2.0 Flash API.

## Core Architecture

### Components

1. **popup.html/popup.js** - User interface and interaction layer
2. **background.js** - Service worker handling API calls and data processing
3. **content.js** - Content script that extracts text from web pages
4. **config.json** - Centralized configuration for all settings
5. **styles.css** - UI styling

## Detailed Internal Flow

### 1. Extension Initialization

**File:** `background.js` (onInstalled listener)

```
1. Extension installed/updated
2. Load config.json
3. Initialize Chrome storage with:
   - API Key: AIzaSyAosk-t-ke2fwHvEXhaqFPpWRuD4bhQDfc (default)
   - API Provider: 'gemini'
4. Log installation confirmation
```

**Storage Structure:**
```javascript
{
  apiKey: "AIzaSyAosk-t-ke2fwHvEXhaqFPpWRuD4bhQDfc",
  apiProvider: "gemini"
}
```

### 2. User Opens Popup

**File:** `popup.js` (DOMContentLoaded)

```
1. Load config.json asynchronously
2. Initialize popup UI state
3. Set up event listeners:
   - Tab switching
   - Generate Summary button
   - Generate Quiz button
   - Settings button
   - Poll creation
4. Load settings from Chrome storage
5. Update UI from config.json
```

**Event Listeners Setup:**
- Tab buttons → `switchTab(tabName)`
- Generate Summary → `generateSummary()`
- Generate Quiz → `generateQuiz()`
- Settings → `openSettings()`

### 3. Content Extraction Flow (Generate Summary)

**File:** `popup.js` → `content.js` → `background.js`

#### Step 3.1: User Clicks "Generate Summary"

**File:** `popup.js` - `generateSummary()`

```
1. Show loading spinner
2. Get current active tab using chrome.tabs.query()
3. Check if tab is accessible
4. Inject content.js into the tab using chrome.scripting.executeScript()
5. Wait 200ms for script injection
6. Send message to content script: { action: 'getCurrentContent' }
7. Wait for response with 5-second timeout
```

**Console Logs:**
```
🔄 [POPUP] Sending summary request to background script
📊 Data being sent:
  - Content length: X
  - Transcript length: Y
  - Text to summarize length: Z
  - Text preview (first 300 chars): ...
  - Is Google Meet: true/false
```

#### Step 3.2: Content Script Extracts Content

**File:** `content.js` - `getCurrentContent()`

**For Regular Web Pages:**
```
1. Clone the document (to avoid modifying live page)
2. Remove script, style, noscript, iframe, embed, object elements
3. Find main content area (main, article, [role="main"], .content, #content)
4. Extract text content
5. Limit to 50,000 characters
```

**For Google Meet:**
```
1. Check if URL matches meet.google.com pattern
2. Call extractGoogleMeetTranscriptsRealTime()
3. Scan all visible div, span, p, section, article elements
4. Filter elements:
   - Skip hidden elements (display: none, visibility: hidden, opacity: 0)
   - Skip UI elements (mute, unmute, camera, etc.)
   - Skip elements with multiple line breaks
   - Prioritize elements in bottom 60% of screen (where captions appear)
5. Extract text from aria-live regions
6. Extract text from elements with jsname attributes (Google Meet pattern)
7. Extract text from video text tracks (WebVTT)
8. Deduplicate using Set with text hashes
9. Combine all transcript text
10. Limit to 100,000 characters
```

**Return Structure:**
```javascript
{
  content: "Page text content...",
  transcript: "Video/audio transcript text..."
}
```

#### Step 3.3: Popup Receives Content and Sends to Background

**File:** `popup.js` - `generateSummary()` (continued)

```
1. Check if Google Meet:
   - If yes: Require transcript (min 20 chars)
   - If no: Require content OR transcript
2. Determine text to summarize:
   - Google Meet: Use transcript (prioritized)
   - Others: Use transcript if available, else content
3. Send message to background script:
   {
     action: 'generateSummaryRealTime',
     content: "...",
     transcript: "..."
   }
```

#### Step 3.4: Background Script Processes Request

**File:** `background.js` - Message Listener

```
1. Receive message: { action: 'generateSummaryRealTime', content, transcript }
2. Call generateSummaryRealTime(content, transcript)
3. Return response: { summary: "..." }
```

**File:** `background.js` - `generateSummaryRealTime()`

```
1. Determine text to summarize:
   - If transcript exists and > 50 chars: use transcript
   - Else: use content
2. Validate: text must be > 50 characters
3. Load config.json
4. Get API key and provider from Chrome storage
5. If no API key, use default: AIzaSyAosk-t-ke2fwHvEXhaqFPpWRuD4bhQDfc
6. Call generateSummaryWithAPI(textToSummarize, apiKey, provider)
```

**Console Logs:**
```
📤 [SUMMARY REQUEST]
Content length: X
Transcript length: Y
Text to summarize length: Z
First 200 chars: ...
🔑 API Provider: gemini
🔑 API Key (first 20 chars): AIzaSyAosk-t-ke2fwHv...
🚀 Sending request to API...
```

#### Step 3.5: API Call to Gemini

**File:** `background.js` - `generateSummaryWithAPI()`

```
1. Load config.json
2. Get provider config (Gemini 2.0 Flash)
3. Limit content to 30,000 characters (configurable)
4. Get prompt template from config.json
5. Replace {content} placeholder with actual content
6. Call generateSummaryWithGemini(content, apiKey, prompt, providerConfig)
```

**File:** `background.js` - `generateSummaryWithGemini()`

```
1. Load config.json for system prompt
2. Build enhanced prompt:
   - System prompt: "You are a helpful assistant..."
   - User prompt: "Please provide a detailed summary..."
   - IMPORTANT: Focus on content only, ignore meeting IDs, room numbers, metadata
   - Must be at least 50 words
3. Build request headers:
   - Content-Type: application/json
   - X-goog-api-key: [API_KEY]
4. Build generation config:
   - temperature: 0.7
   - topK: 40
   - topP: 0.95
   - maxOutputTokens: 1024 (minimum 512 for 50+ words)
5. Build request body:
   {
     contents: [{
       parts: [{ text: enhancedPrompt }]
     }],
     generationConfig: { ... }
   }
6. Send POST request to:
   https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent
7. Wait for response
```

**Console Logs:**
```
📡 [GEMINI API REQUEST]
Endpoint: https://generativelanguage.googleapis.com/...
Prompt length: X
Content length being sent: Y
Max output tokens: 1024
API Key (first 20 chars): AIzaSyAosk-t-ke2fwHv...
📤 Sending request to Gemini API...
Request body (first 500 chars): ...
🕐 Request timestamp: 2024-...
📥 Response status: 200 OK
📥 Response headers: {...}
✅ [GEMINI API RESPONSE RECEIVED]
Response structure: [...]
```

#### Step 3.6: Process Gemini Response

**File:** `background.js` - `generateSummaryWithGemini()` (continued)

```
1. Parse JSON response
2. Extract summary from: data.candidates[0].content.parts[0].text
3. Count words in summary
4. If word count < 50:
   - Build extended prompt requesting more detail
   - Increase maxOutputTokens to 1024
   - Send second request to Gemini
   - Use extended summary if successful
5. Validate summary word count
6. Return summary text
```

**Console Logs:**
```
✅ Summary received from GEMINI
Summary word count: X
Summary length (chars): Y
Summary preview: ...
⚠️ Summary is less than 50 words (X), requesting extended version...
🔄 Requesting extended summary from Gemini...
✅ Extended summary received from GEMINI
Extended summary word count: X
✅ Final summary from GEMINI (word count: X)
```

#### Step 3.7: Return Summary to Popup

**File:** `background.js` - `generateSummaryRealTime()` (continued)

```
1. Receive summary from generateSummaryWithAPI()
2. Log summary details
3. Return summary to popup via sendResponse()
```

**Console Logs:**
```
✅ [SUMMARY RECEIVED FROM GEMINI]
Summary length: X
Summary word count: Y
Summary preview: ...
```

**File:** `popup.js` - `generateSummary()` (response handler)

```
1. Receive response: { summary: "..." }
2. Validate summary exists
3. Log summary details
4. Call displaySummary(summary)
5. Show summary in UI
```

**Console Logs:**
```
📥 [POPUP] Response received from background script
✅ Summary received successfully
Summary length: X
Summary word count: Y
Summary preview: ...
✅ Summary is from GEMINI API
```

### 4. Summary Display

**File:** `popup.js` - `displaySummary()`

```
1. Get summaryContent element
2. Replace newlines with <br> tags
3. Display in summary tab
4. Summary is NOT stored (real-time mode)
```

### 5. Google Meet Specific Flow

**File:** `content.js` - `extractGoogleMeetTranscriptsRealTime()`

**Detection:**
```
1. Check URL pattern: /(^|\.)meet\.google\./
2. If match, use Google Meet extraction
```

**Extraction Methods (in order):**

**Method 1: Comprehensive Element Scan**
```
- Query all div, span, p, section, article elements
- Filter by visibility (not hidden, opacity > 0, has dimensions)
- Filter by text length (10-500 chars)
- Filter out UI keywords (mute, unmute, camera, etc.)
- Filter out multi-line breaks (not captions)
- Check if in caption area (bottom 60% of screen)
- Extract text and deduplicate
```

**Method 2: ARIA Live Regions**
```
- Query [aria-live], [role="status"], [role="alert"]
- Extract text from these accessibility regions
- Captions often use aria-live for screen readers
```

**Method 3: Google Meet Patterns**
```
- Query elements with [jsname] (Google Meet pattern)
- Query [data-speaker-id], [data-participant-id]
- Query elements with caption/subtitle/transcript in class/id
- Extract text from these
```

**Method 4: Video Text Tracks**
```
- Query all video elements
- Access textTracks property
- Iterate through tracks
- Extract cues from subtitles/captions tracks
- Combine all cue text
```

**Deduplication:**
```
- Use Set with text hash (first 100 chars, lowercase)
- Prevents duplicate transcript segments
- Ensures clean, unique transcript
```

### 6. Settings Management

**File:** `popup.js` - `openSettings()`

```
1. Remove 'hidden' class from settings modal
2. Set display: flex
3. Call loadSettings()
4. Focus on API key input
```

**File:** `popup.js` - `loadSettings()`

```
1. Load config.json
2. Get storage keys from config
3. Read from Chrome storage: apiKey, apiProvider
4. Populate form fields:
   - API Key input
   - API Provider dropdown
5. Set default provider if not set
```

**File:** `popup.js` - `saveSettings()`

```
1. Get values from form:
   - API Key (trimmed)
   - API Provider
2. Load config.json
3. Validate provider exists
4. Save to Chrome storage
5. Show success message
6. Close modal
```

### 7. Error Handling

**Content Extraction Errors:**
```
- Try-catch around DOM queries
- Skip elements that cause errors
- Return empty string if all methods fail
- Log errors to console
```

**API Errors:**
```
- Check response.ok status
- Parse error response
- Log detailed error information
- Return error message to user
- Fallback to demo mode if API fails
```

**Timeout Handling:**
```
- 5-second timeout for content extraction
- Error message if timeout occurs
- User can retry
```

### 8. Data Flow Diagram

```
User Action (Click "Generate Summary")
    ↓
popup.js: generateSummary()
    ↓
chrome.scripting.executeScript() → Inject content.js
    ↓
chrome.tabs.sendMessage() → { action: 'getCurrentContent' }
    ↓
content.js: getCurrentContent()
    ↓
Extract content/transcript from DOM
    ↓
Return { content, transcript }
    ↓
popup.js: Receive content
    ↓
chrome.runtime.sendMessage() → { action: 'generateSummaryRealTime' }
    ↓
background.js: Message Listener
    ↓
generateSummaryRealTime()
    ↓
generateSummaryWithAPI()
    ↓
generateSummaryWithGemini()
    ↓
fetch() → POST to Gemini API
    ↓
Parse JSON response
    ↓
Validate word count (≥50 words)
    ↓
Return summary
    ↓
popup.js: Receive summary
    ↓
displaySummary()
    ↓
Show in UI
```

### 9. Configuration System

**File:** `config.json`

**Structure:**
```json
{
  "api": {
    "defaultProvider": "gemini",
    "providers": {
      "gemini": {
        "endpoint": "...",
        "apiKeyHeader": "X-goog-api-key",
        "generationConfig": {
          "temperature": 0.7,
          "topK": 40,
          "topP": 0.95,
          "maxOutputTokens": 1024
        }
      }
    }
  },
  "prompts": {
    "summary": {
      "system": "...",
      "user": "..."
    }
  },
  "extension": {
    "contentLimit": 30000,
    "defaultQuestionCount": 5
  }
}
```

**Loading:**
- All files load config.json using `fetch()`
- Cached in memory after first load
- Used for prompts, API endpoints, UI text

### 10. Storage System

**Chrome Storage (chrome.storage.local):**
```
Stored:
- apiKey: User's API key (or default)
- apiProvider: 'gemini' or 'openai'

NOT Stored:
- Session data (real-time mode)
- Summaries (generated on-demand)
- Quizzes (generated on-demand)
- Content (extracted on-demand)
```

**Why No Storage:**
- Real-time mode: Everything generated on-demand
- Privacy: No data persistence
- Performance: No storage overhead

### 11. Prompt Engineering

**System Prompt:**
```
"You are a helpful assistant that creates comprehensive, 
informative summaries of educational content. Always provide 
summaries that are at least 50 words long, expanding on key 
points and providing context. Focus ONLY on the actual 
content and topics discussed, not on meeting IDs, room 
numbers, technical metadata, or system messages."
```

**User Prompt:**
```
"Please provide a detailed summary of the following content. 
The summary must be at least 50 words long.

IMPORTANT INSTRUCTIONS:
1. Focus ONLY on the actual topics, concepts, and information 
   discussed in the content
2. IGNORE and DO NOT include: meeting IDs, room numbers, 
   participant IDs, technical metadata, system messages, or 
   any non-content information
3. You MAY include: who was speaking/hosting/explaining 
   (if mentioned in the content), key topics discussed, 
   main ideas, important details, and conclusions
4. If the content is brief, expand on the concepts and 
   provide additional context
5. Write the summary as if you're explaining the content 
   to someone who wasn't present

Content to summarize:
{content}"
```

**Enhancement:**
- If summary < 50 words, add instruction to expand
- Request more detail in second API call if needed

### 12. Security & Privacy

**API Key:**
- Stored in Chrome storage (encrypted by Chrome)
- Sent only as HTTP header to Gemini API
- Never logged in full (only first 20 chars)
- User can change in settings

**Data Privacy:**
- Content sent to API only when user clicks "Generate"
- No data stored locally
- No tracking or analytics
- No data sent to third parties except Gemini API

**Content Script:**
- Only injected when user clicks "Generate Summary"
- Doesn't modify the page (uses clone)
- No persistent scripts running

### 13. Performance Optimizations

**Content Extraction:**
- Limits: 50,000 chars (content), 100,000 chars (transcript)
- Deduplication prevents processing same text twice
- Efficient DOM queries with specific selectors

**API Calls:**
- Single request (or two if < 50 words)
- Token limits prevent excessive generation
- Timeout handling prevents hanging

**UI:**
- Async/await for non-blocking operations
- Loading spinners for user feedback
- Error messages guide user actions

### 14. Browser Compatibility

**Chrome Extension APIs Used:**
- chrome.storage.local
- chrome.tabs.query
- chrome.scripting.executeScript
- chrome.tabs.sendMessage
- chrome.runtime.sendMessage
- chrome.runtime.onMessage

**Manifest V3:**
- Service worker (background.js)
- Content scripts (injected programmatically)
- Host permissions for all URLs

### 15. Debugging & Logging

**Console Logs:**
- 📤 Outgoing requests
- 📥 Incoming responses
- ✅ Success operations
- ❌ Errors
- ⚠️ Warnings
- 🔄 Retries/extensions
- 📡 API calls
- 🔑 Authentication

**Error Tracking:**
- All errors logged to console
- User-friendly error messages
- Detailed error info for debugging

## Summary

**AS's Summarizer** is a real-time, privacy-focused Chrome extension that:
1. Extracts content from web pages or Google Meet transcripts
2. Sends content to Gemini 2.0 Flash API
3. Generates comprehensive summaries (≥50 words)
4. Focuses on actual content, ignoring metadata
5. Displays summaries without storing data
6. Provides detailed console logging for debugging

The extension prioritizes user privacy, real-time processing, and content-focused summarization.

