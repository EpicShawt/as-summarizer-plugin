// Config loader utility for the Chrome extension
// Loads and provides access to config.json

let config = null;

async function loadConfig() {
  if (config) {
    return config;
  }

  try {
    const response = await fetch(chrome.runtime.getURL('config.json'));
    config = await response.json();
    return config;
  } catch (error) {
    console.error('Failed to load config.json:', error);
    // Return default config as fallback
    return getDefaultConfig();
  }
}

function getDefaultConfig() {
  return {
    api: {
      defaultProvider: 'gemini',
      providers: {
        gemini: {
          name: 'Google Gemini 2.0 Flash',
          displayName: 'Google Gemini 2.0 Flash (FREE - Recommended)',
          isFree: true,
          endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
          apiKeyHeader: 'X-goog-api-key',
          apiKeyUrl: 'https://makersuite.google.com/app/apikey',
          model: 'gemini-2.0-flash',
          version: 'v1beta'
        }
      }
    },
    extension: {
      defaultQuestionCount: 5,
      minQuestionCount: 1,
      maxQuestionCount: 20
    }
  };
}

// Helper functions to access config values
async function getConfig() {
  return await loadConfig();
}

async function getApiConfig(provider = null) {
  const cfg = await loadConfig();
  const providerName = provider || cfg.api.defaultProvider;
  return cfg.api.providers[providerName] || cfg.api.providers[cfg.api.defaultProvider];
}

async function getExtensionConfig() {
  const cfg = await loadConfig();
  return cfg.extension;
}

async function getUIConfig() {
  const cfg = await loadConfig();
  return cfg.ui;
}

async function getPromptsConfig() {
  const cfg = await loadConfig();
  return cfg.prompts;
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { loadConfig, getConfig, getApiConfig, getExtensionConfig, getUIConfig, getPromptsConfig };
}

