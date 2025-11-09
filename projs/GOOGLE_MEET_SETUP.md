# Google Meet Transcript Setup Guide

## How to Use with Google Meet

### Step 1: Enable Captions in Google Meet

1. **Join a Google Meet call**
2. **Click the "More options" button** (3 dots) at the bottom
3. **Select "Turn on captions"** (or press `Ctrl+Shift+C` / `Cmd+Shift+C`)
4. **Wait for captions to appear** - they should show at the bottom of the screen

### Step 2: Use the Extension

1. **Open the extension popup** (click the extension icon)
2. **Click "Generate Summary"** or "Generate Quiz"
3. **The extension will:**
   - Capture live captions from Google Meet
   - Send them to the AI API
   - Generate summary/quiz in real-time

## Troubleshooting

### Captions Not Appearing
- Make sure someone is speaking in the meeting
- Check that captions are enabled (look for the CC icon)
- Try toggling captions off and on again
- Captions may take a few seconds to start

### Extension Not Capturing Transcript
- Make sure you're on a Google Meet page (`meet.google.com`)
- Ensure captions are visible on screen
- Try refreshing the page and enabling captions again
- Check browser console for errors (F12 → Console)

### No Transcript Found Error
- Verify captions are enabled and visible
- Wait a few seconds after someone speaks
- Try clicking "Generate Summary" again
- Make sure you're in an active meeting (not just the lobby)

## How It Works

1. **Extension detects Google Meet** (checks URL)
2. **Scans the page** for caption text in real-time
3. **Captures spoken text** from live captions
4. **Sends to AI API** for processing
5. **Generates summary/quiz** instantly

## Tips

- **Best results**: Let the meeting run for a few minutes before generating summary
- **Live captions**: The extension captures text as it appears on screen
- **Real-time**: No storage - generates on-demand
- **Multiple speakers**: Captures all spoken text regardless of speaker

## Technical Details

The extension:
- Detects Google Meet by URL pattern
- Scans visible DOM elements for caption text
- Looks for text in bottom area of screen (where captions appear)
- Filters out UI elements and navigation text
- Combines all caption text into transcript
- Sends to Gemini API for processing

## Privacy

- **Captions are captured locally** (in your browser)
- **Only sent to API** when you click "Generate Summary/Quiz"
- **Not stored** - processed in real-time only
- **No recording** - only captures visible captions

