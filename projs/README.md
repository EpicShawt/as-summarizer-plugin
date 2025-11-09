# Session Summary & Quiz Generator Chrome Extension

A Chrome extension that captures learning session content, generates AI-powered summaries, creates interactive quizzes, and supports polls.

## Features

- 📝 **Session Recording**: Automatically captures content from web pages and video sessions
- 🤖 **AI-Powered Summaries**: Generate concise summaries of your learning sessions
- 🎯 **Interactive Quizzes**: Create custom quizzes based on session content
- 📊 **Polls**: Create and manage interactive polls
- 📚 **Session History**: View and revisit past learning sessions

## Installation

### From Source

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in the top right)
4. Click "Load unpacked"
5. Select the folder containing the extension files
6. The extension should now appear in your extensions list

### Icon Setup

The extension expects icons in the `icons/` directory:
- `icon16.png` (16x16 pixels)
- `icon48.png` (48x48 pixels)
- `icon128.png` (128x128 pixels)

You can create placeholder icons or use any PNG images of these sizes. For a quick setup, you can create simple colored squares using any image editor.

## Configuration

### API Key Setup

**🚀 Recommended: Google Gemini 2.0 Flash (FREE!)**

1. Get your free Gemini API key:
   - Visit [Google AI Studio](https://makersuite.google.com/app/apikey)
   - Sign in with your Google account
   - Click "Create API Key"
   - Copy your API key

2. Configure the extension:
   - Click the extension icon in Chrome
   - Click the settings (⚙️) button
   - Select "Google Gemini 2.0 Flash (FREE - Recommended)" as the provider
   - Paste your Gemini API key
   - Click "Save Settings"

**Alternative: OpenAI (Paid)**
- Get your API key from [OpenAI Platform](https://platform.openai.com/api-keys)
- Select "OpenAI GPT-4" as the provider in settings

### Supported AI Providers

- **Google Gemini 2.0 Flash** (FREE - Default): Fast, free, and perfect for summaries and quizzes
- **OpenAI GPT-4** (Paid): Premium option with advanced capabilities
- **Demo Mode**: Works without API key but with limited functionality

## Usage

### Starting a Session

1. Navigate to any webpage or learning platform
2. Click the extension icon
3. Click "Start Session" to begin recording
4. The extension will automatically capture page content and transcripts

### Generating a Summary

1. While in a session or after ending it, go to the "Summary" tab
2. Click "Generate Summary"
3. The AI will analyze the session content and generate a concise summary

### Creating a Quiz

1. Go to the "Quiz" tab
2. Select the number of questions (1-20)
3. Click "Generate Quiz"
4. Answer the questions and see your results

### Creating Polls

1. Go to the "Polls" tab
2. Enter a poll question
3. Add at least 2 options (click "+ Add Option" for more)
4. Click "Create Poll"
5. Click on options to vote

### Viewing History

1. Go to the "History" tab
2. Click on any previous session to load it
3. View summaries and quizzes from past sessions

## File Structure

```
.
├── manifest.json          # Extension manifest
├── background.js          # Service worker for background tasks
├── content.js            # Content script for page interaction
├── popup.html            # Extension popup UI
├── popup.js              # Popup functionality
├── styles.css            # Popup styling
├── api-service.js        # AI API integration
├── icons/                # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md             # This file
```

## Technical Details

### Content Script

The content script (`content.js`) runs on all web pages and:
- Extracts text content from the page
- Monitors for video transcripts
- Tracks session duration
- Updates session data periodically

### Background Script

The background script (`background.js`) handles:
- Session data storage
- AI API calls for summary and quiz generation
- Message passing between components

### Storage

All data is stored locally in Chrome's storage API:
- Session content and metadata
- Generated summaries and quizzes
- Polls and votes
- User settings (API keys)

## Development

### Modifying the Extension

1. Make changes to the source files
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Test your changes

### Adding AI Providers

To add support for additional AI providers:

1. Update `api-service.js` with the new provider's API endpoints
2. Add the provider to the `getBaseURL` method
3. Implement a `call<Provider>` method
4. Update the background script to use the new provider

## Limitations

- Demo mode provides basic functionality without AI features
- Content extraction works best with standard HTML pages
- Video transcript detection depends on page structure
- **Gemini Pro**: Free tier has generous limits, perfect for personal use
- **OpenAI**: API usage incurs costs based on your provider's pricing

## Privacy

- All data is stored locally in your browser
- API keys are stored securely in Chrome's storage
- No data is sent to third parties except your configured AI provider
- Session content is only sent to AI providers when generating summaries/quizzes

## Troubleshooting

### Extension not loading
- Ensure all files are in the same directory
- Check that `manifest.json` is valid JSON
- Verify icons exist in the `icons/` directory

### API errors
- Verify your API key is correct
- Check your API provider's status
- Ensure you have sufficient API credits/quota

### Content not captured
- Some pages may block content scripts
- Try refreshing the page
- Check browser console for errors

## License

MIT License - feel free to modify and distribute as needed.

## Contributing

Contributions are welcome! Please feel free to submit issues or pull requests.

