# Configuration Guide

This extension uses a centralized `config.json` file to manage all settings, API configurations, UI text, and other customizable values throughout the project.

## Config File Structure

The `config.json` file contains several main sections:

### 1. API Configuration (`api`)

```json
{
  "api": {
    "defaultProvider": "gemini",
    "providers": {
      "gemini": { ... },
      "openai": { ... }
    }
  }
}
```

**Fields:**
- `defaultProvider`: The default API provider to use
- `providers`: Object containing provider configurations

**Provider Configuration:**
- `name`: Provider name
- `displayName`: Name shown in UI dropdown
- `isFree`: Boolean indicating if the provider is free
- `endpoint`: API endpoint URL
- `apiKeyHeader`: HTTP header name for API key (e.g., "X-goog-api-key" or "Authorization")
- `apiKeyUrl`: URL where users can get an API key
- `model`: Model name to use
- `version`: API version
- `authPrefix`: Optional prefix for API key (e.g., "Bearer " for OpenAI)
- `generationConfig`: Configuration for AI generation (temperature, tokens, etc.)

### 2. Extension Settings (`extension`)

```json
{
  "extension": {
    "name": "Session Summary & Quiz Generator",
    "version": "1.0.0",
    "description": "...",
    "defaultQuestionCount": 5,
    "minQuestionCount": 1,
    "maxQuestionCount": 20,
    "contentLimit": 30000,
    "updateInterval": 30000,
    "defaultPollOptions": 2
  }
}
```

### 3. UI Text (`ui`)

Contains all user-facing text:

- `tabs`: Tab names
- `messages`: Status and notification messages
- `placeholders`: Placeholder text for inputs and empty states
- `labels`: Button and form labels

### 4. Prompts (`prompts`)

AI prompts for summary and quiz generation:

```json
{
  "prompts": {
    "summary": {
      "system": "System prompt for summary generation",
      "user": "User prompt template with {content} placeholder"
    },
    "quiz": {
      "system": "System prompt for quiz generation",
      "user": "User prompt template with {count} and {content} placeholders"
    }
  }
}
```

### 5. Storage Keys (`storage`)

Storage keys used in Chrome storage API:

```json
{
  "storage": {
    "keys": {
      "sessions": "sessions",
      "currentSession": "currentSession",
      "apiKey": "apiKey",
      "apiProvider": "apiProvider",
      "polls": "polls"
    }
  }
}
```

### 6. Icons (`icons`)

Icon file paths and sizes:

```json
{
  "icons": {
    "path": "icons/",
    "sizes": [16, 48, 128],
    "files": {
      "16": "icon16.png",
      "48": "icon48.png",
      "128": "icon128.png"
    }
  }
}
```

## How to Modify Configuration

### Adding a New API Provider

1. Open `config.json`
2. Add a new entry to `api.providers`:

```json
{
  "api": {
    "providers": {
      "your-provider": {
        "name": "Your Provider Name",
        "displayName": "Your Provider (FREE)",
        "isFree": true,
        "endpoint": "https://api.example.com/v1/endpoint",
        "apiKeyHeader": "Authorization",
        "apiKeyUrl": "https://example.com/api-keys",
        "model": "model-name",
        "version": "v1",
        "generationConfig": {
          "temperature": 0.7,
          "maxOutputTokensSummary": 1024,
          "maxOutputTokensQuiz": 2048
        }
      }
    }
  }
}
```

3. Update the code in `background.js` to handle the new provider in `generateSummaryWithAPI` and `generateQuizWithAPI` functions

### Changing Default Values

Simply modify the values in `config.json`:

- Change default question count: `extension.defaultQuestionCount`
- Change content limit: `extension.contentLimit`
- Change default provider: `api.defaultProvider`
- Modify prompts: `prompts.summary` or `prompts.quiz`

### Customizing UI Text

Update any text in the `ui` section:

- Tab names: `ui.tabs`
- Messages: `ui.messages`
- Placeholders: `ui.placeholders`
- Labels: `ui.labels`

### Changing Storage Keys

If you need to change storage key names (for migration or compatibility), update `storage.keys`:

```json
{
  "storage": {
    "keys": {
      "sessions": "my_custom_sessions_key",
      "apiKey": "my_api_key"
    }
  }
}
```

## How It Works

1. **Loading Config**: The config is loaded once when the extension starts using `loadConfig()` function
2. **Caching**: Config is cached in memory for performance
3. **Fallback**: If config.json fails to load, default fallback values are used
4. **Dynamic Updates**: UI elements are updated from config on initialization

## Files Using Config

- `background.js`: API calls, storage operations, default values
- `popup.js`: UI updates, settings, labels, placeholders
- `popup.html`: Static structure (dynamically updated by popup.js)

## Best Practices

1. **Keep it JSON Valid**: Always validate JSON syntax before saving
2. **Backup**: Keep a backup of working config.json
3. **Version Control**: Commit config.json to version control
4. **Documentation**: Update this guide when adding new config options
5. **Testing**: Test after any config changes

## Example: Quick Customization

Want to change the default question count to 10?

```json
{
  "extension": {
    "defaultQuestionCount": 10
  }
}
```

Want to change the summary prompt?

```json
{
  "prompts": {
    "summary": {
      "system": "You are an expert summarizer.",
      "user": "Summarize this content in 300 words:\n\n{content}"
    }
  }
}
```

That's it! The changes will be reflected throughout the extension automatically.

