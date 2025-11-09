# Data Storage & Privacy Guide

This document explains where your data is stored and what gets sent to external APIs.

## 📦 Storage Location

**All data is stored locally in your browser using Chrome's Local Storage API.**

### Storage Details:
- **Location**: Chrome's local storage (persistent, not cache)
- **Storage Type**: `chrome.storage.local` (Chrome Extension API)
- **Persistence**: Data persists even after browser restart
- **Storage Limit**: Up to 10MB per extension (plenty for your sessions)
- **Access**: Only your extension can access this data

### What Gets Stored:

```javascript
{
  sessions: [
    {
      id: "session_1234567890",
      url: "https://example.com/video",
      title: "Video Title",
      timestamp: 1234567890,
      content: "Page content text...",        // ✅ Stored locally
      transcript: "Video transcript text...", // ✅ Stored locally
      duration: 3600,
      summary: "Generated summary...",        // ✅ Stored locally (after generation)
      quiz: { questions: [...] }              // ✅ Stored locally (after generation)
    }
  ],
  currentSession: "session_1234567890",
  apiKey: "your-api-key",                     // ✅ Stored locally (encrypted by Chrome)
  apiProvider: "gemini",
  polls: [...]                                // ✅ Stored locally
}
```

## 🔄 Data Flow

### 1. **Content Capture** (Local Only)
```
Web Page → Content Script → Chrome Storage (Local)
```
- Page content and transcripts are captured
- **NOT sent anywhere** - stored locally immediately
- Happens when you click "Start Session"

### 2. **Summary Generation** (API Call)
```
Chrome Storage → Background Script → AI API (Gemini/OpenAI) → Summary → Chrome Storage
```

**What gets sent to API:**
- ✅ **Content/Transcript text** (the actual text from the page/video)
- ✅ **Your prompt** (instructions for summary generation)
- ❌ **NOT your summaries** (summaries are generated, not sent)
- ❌ **NOT your API key** (stays in browser, sent as header)

**What comes back:**
- ✅ **Generated summary** (text response from AI)
- ✅ **Stored locally** immediately after generation

### 3. **Quiz Generation** (API Call)
```
Chrome Storage → Background Script → AI API → Quiz JSON → Chrome Storage
```

**What gets sent:**
- ✅ **Content/Transcript text**
- ✅ **Question count**
- ✅ **Quiz generation prompt**

**What comes back:**
- ✅ **Quiz questions** (JSON format)
- ✅ **Stored locally** immediately

## 🔒 Privacy & Security

### ✅ What Stays Local (Never Sent):
- Your session history
- Generated summaries (after creation)
- Generated quizzes (after creation)
- Your polls
- Session metadata (URLs, titles, timestamps)

### ⚠️ What Gets Sent to API:
- **Content/Transcript text** (only when generating summary/quiz)
- **Your API key** (as authentication header)
- **Generation prompts** (instructions for AI)

### 🔐 API Key Storage:
- Stored in `chrome.storage.local`
- Encrypted by Chrome's storage system
- Only sent as HTTP header to your chosen API provider
- Never logged or exposed in code

## 📊 Storage Breakdown

### Session Data Structure:
```javascript
{
  // Captured locally (never sent)
  content: "Page text...",           // ~50KB max
  transcript: "Video transcript...", // ~100KB max
  
  // Generated and stored locally
  summary: "AI-generated summary...", // ~1-2KB
  quiz: { questions: [...] },        // ~5-10KB
  
  // Metadata (local only)
  url: "...",
  title: "...",
  timestamp: 1234567890,
  duration: 3600
}
```

## 🗑️ How to Clear Data

### Option 1: Clear via Extension
- Go to History tab
- Delete individual sessions

### Option 2: Clear via Chrome
1. Go to `chrome://extensions/`
2. Find your extension
3. Click "Details"
4. Click "Storage" → "Clear storage"

### Option 3: Clear All Extension Data
1. Right-click extension icon
2. "Remove from Chrome"
3. Reinstall (this clears all data)

## 📈 Storage Usage

**Typical Session:**
- Content: ~10-50 KB
- Transcript: ~20-100 KB
- Summary: ~1-2 KB
- Quiz: ~5-10 KB
- **Total per session: ~50-200 KB**

**With 100 sessions:**
- Total: ~5-20 MB (well under 10MB limit)

## 🔍 Where to Find Stored Data

### In Chrome DevTools:
1. Open DevTools (F12)
2. Go to **Application** tab
3. Expand **Storage** → **Local Storage**
4. Click on `chrome-extension://[your-extension-id]`
5. Look for keys: `sessions`, `apiKey`, `apiProvider`, `polls`

### Programmatically:
```javascript
// In extension console
chrome.storage.local.get(null, (data) => {
  console.log('All stored data:', data);
});
```

## 🚨 Important Notes

1. **Summaries are NOT sent to API** - Only content is sent for processing
2. **All generated content stays local** - Summaries and quizzes are stored in your browser
3. **API only sees content when generating** - Not your summaries or history
4. **Data persists** - Not cache, it's permanent local storage
5. **You control the data** - Can delete anytime via extension or Chrome settings

## 🔄 API Communication Flow

### When You Generate Summary:

```
1. Extension reads content/transcript from local storage
2. Sends ONLY the content text to API (Gemini/OpenAI)
3. API processes and returns summary
4. Extension stores summary in local storage
5. Summary is displayed to you
```

**What API sees:**
- Content/transcript text
- Your prompt (instructions)
- Your API key (for authentication)

**What API does NOT see:**
- Your previous summaries
- Your session history
- Your quizzes
- Any other personal data

## 💡 Best Practices

1. **Regular Cleanup**: Delete old sessions you don't need
2. **API Key Security**: Don't share your API key
3. **Privacy**: Be aware that content is sent to API when generating summaries
4. **Storage Management**: Extension handles storage automatically, but you can clear if needed

## 📝 Summary

- ✅ **All data stored locally** in Chrome's local storage (not cache)
- ✅ **Summaries stored locally** after generation
- ⚠️ **Content sent to API** only when generating summary/quiz
- ✅ **Generated summaries/quizzes** never sent to API
- ✅ **Your data stays private** - only content text goes to API for processing

