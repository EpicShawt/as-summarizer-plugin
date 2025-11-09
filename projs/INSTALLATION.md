# Installation Guide

## Quick Setup

### Step 1: Generate Icons

You have three options to create the required icons:

#### Option A: Using Python (requires Pillow)
```bash
pip install Pillow
python3 generate-icons.py
```

#### Option B: Using the HTML Tool
1. Open `create-icons.html` in your browser
2. Click "Generate Icons"
3. Click "Download Icons"
4. Move the downloaded PNG files to the `icons/` directory

#### Option C: Manual Creation
Create three PNG files in the `icons/` directory:
- `icon16.png` (16x16 pixels)
- `icon48.png` (48x48 pixels)
- `icon128.png` (128x128 pixels)

You can use any image editor or online icon generator. For a quick test, you can create simple colored squares.

### Step 2: Load Extension in Chrome

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in the top right corner)
3. Click "Load unpacked"
4. Select the project directory (`/Users/akshatsrivastava/Desktop/projs`)
5. The extension should now appear in your extensions list

### Step 3: Configure API Key (Optional)

1. Click the extension icon in Chrome
2. Click the settings (⚙️) button
3. Enter your OpenAI API key (get it from https://platform.openai.com/api-keys)
4. Click "Save Settings"

**Note:** The extension works in demo mode without an API key, but AI-powered features (summaries and quizzes) will be limited.

## Testing

1. Navigate to any webpage
2. Click the extension icon
3. Click "Start Session"
4. Browse the page for a few seconds
5. Click "Generate Summary" or "Generate Quiz" to test functionality

## Troubleshooting

### Extension won't load
- Ensure all files are present in the project directory
- Check that `manifest.json` is valid JSON
- Verify icons exist in the `icons/` directory

### Icons not showing
- Make sure icon files are named exactly: `icon16.png`, `icon48.png`, `icon128.png`
- Verify icons are in the `icons/` subdirectory
- Check that icon files are valid PNG images

### API errors
- Verify your API key is correct
- Check that you have API credits/quota available
- Ensure your internet connection is working
- The extension will fall back to demo mode if API calls fail

## Next Steps

- Start using the extension on educational websites
- Create quizzes and polls
- Review your session history
- Customize the extension for your needs

