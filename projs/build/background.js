// Background service worker for Session Summary & Quiz Generator

let config = null;

// Load config on startup
async function loadConfig() {
  if (config) return config;
  
  try {
    const response = await fetch(chrome.runtime.getURL('config.json'));
    config = await response.json();
    return config;
  } catch (error) {
    console.error('Failed to load config.json:', error);
    // Fallback to default
    config = {
      api: { defaultProvider: 'gemini' },
      extension: { defaultQuestionCount: 5 },
      storage: { keys: { apiProvider: 'apiProvider', apiKey: 'apiKey' } }
    };
    return config;
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const cfg = await loadConfig();
  console.log('Session Summary & Quiz Generator installed');
  // Initialize storage with config defaults
  chrome.storage.local.set({
    sessions: [],
    currentSession: null,
    apiKey: null,
    apiProvider: cfg.api.defaultProvider || 'gemini'
  });
});

// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'saveSessionData') {
    saveSessionData(request.data);
    sendResponse({ success: true });
  } else if (request.action === 'getSessionData') {
    getSessionData(request.sessionId).then(data => {
      sendResponse({ data });
    });
    return true; // Keep channel open for async response
  } else if (request.action === 'generateSummary') {
    generateSummary(request.sessionData).then(summary => {
      sendResponse({ summary });
    });
    return true;
  } else if (request.action === 'generateQuiz') {
    generateQuiz(request.sessionData, request.count).then(quiz => {
      sendResponse({ quiz });
    });
    return true;
  }
});

// Save session data
async function saveSessionData(data) {
  const result = await chrome.storage.local.get(['sessions']);
  const sessions = result.sessions || [];
  
  const sessionData = {
    id: data.id || Date.now().toString(),
    url: data.url,
    title: data.title,
    timestamp: data.timestamp || Date.now(),
    content: data.content || '',
    transcript: data.transcript || '',
    duration: data.duration || 0,
    summary: data.summary || null,
    quiz: data.quiz || null
  };

  // Update or add session
  const existingIndex = sessions.findIndex(s => s.id === sessionData.id);
  if (existingIndex >= 0) {
    sessions[existingIndex] = { ...sessions[existingIndex], ...sessionData };
  } else {
    sessions.push(sessionData);
  }

  await chrome.storage.local.set({ 
    sessions,
    currentSession: sessionData.id 
  });
}

// Get session data
async function getSessionData(sessionId) {
  const result = await chrome.storage.local.get(['sessions']);
  const sessions = result.sessions || [];
  return sessions.find(s => s.id === sessionId) || null;
}

// Generate summary using AI
async function generateSummary(sessionData) {
  const content = sessionData.transcript || sessionData.content || '';
  
  if (!content) {
    return 'No content available to summarize.';
  }

  try {
    const cfg = await loadConfig();
    const storageKeys = cfg.storage.keys;
    const result = await chrome.storage.local.get([storageKeys.apiKey, storageKeys.apiProvider]);
    const apiKey = result[storageKeys.apiKey];
    const provider = result[storageKeys.apiProvider] || cfg.api.defaultProvider;

    if (apiKey) {
      // Use AI API if key is configured
      return await generateSummaryWithAPI(content, apiKey, provider);
    } else {
      // Fallback to demo mode
      return await generateSummaryDemo(content);
    }
  } catch (error) {
    console.error('Error generating summary:', error);
    // Fallback to demo mode on error
    return await generateSummaryDemo(content);
  }
}

// Generate summary with AI API
async function generateSummaryWithAPI(content, apiKey, provider = 'gemini') {
  const cfg = await loadConfig();
  const providerConfig = cfg.api.providers[provider];
  
  if (!providerConfig) {
    throw new Error('Unsupported API provider');
  }

  const contentLimit = cfg.extension.contentLimit || 30000;
  const promptTemplate = cfg.prompts.summary.user;
  const prompt = promptTemplate.replace('{content}', content.substring(0, contentLimit));

  if (provider === 'gemini') {
    return await generateSummaryWithGemini(content, apiKey, prompt, providerConfig);
  } else if (provider === 'openai') {
    return await generateSummaryWithOpenAI(content, apiKey, prompt, providerConfig);
  } else {
    throw new Error('Unsupported API provider');
  }
}

// Generate summary with Gemini 2.0 Flash (FREE)
async function generateSummaryWithGemini(content, apiKey, prompt, providerConfig) {
  const cfg = await loadConfig();
  const systemPrompt = cfg.prompts.summary.system;
  const fullPrompt = `${systemPrompt}\n\n${prompt}`;

  const headers = {
    'Content-Type': 'application/json'
  };
  headers[providerConfig.apiKeyHeader] = apiKey;

  const generationConfig = {
    ...providerConfig.generationConfig,
    maxOutputTokens: providerConfig.generationConfig.maxOutputTokensSummary
  };

  const response = await fetch(providerConfig.endpoint, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify({
      contents: [{
        parts: [{
          text: fullPrompt
        }]
      }],
      generationConfig: generationConfig
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'Gemini API request failed');
  }

  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}

// Generate summary with OpenAI (fallback)
async function generateSummaryWithOpenAI(content, apiKey, prompt, providerConfig) {
  const cfg = await loadConfig();
  const systemPrompt = cfg.prompts.summary.system;
  
  const headers = {
    'Content-Type': 'application/json'
  };
  const authPrefix = providerConfig.authPrefix || 'Bearer ';
  headers[providerConfig.apiKeyHeader] = authPrefix + apiKey;

  const response = await fetch(providerConfig.endpoint, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify({
      model: providerConfig.model,
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: providerConfig.generationConfig.temperature,
      max_tokens: providerConfig.generationConfig.maxTokensSummary
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'API request failed');
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// Demo mode summary generation
async function generateSummaryDemo(content) {
  const cfg = await loadConfig();
  const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const summaryLength = Math.min(5, Math.ceil(sentences.length / 3));
  const summary = sentences.slice(0, summaryLength).join('. ') + '.';
  const demoMessage = cfg.ui.messages.demoMode || 'Summary generated (demo mode). For better summaries, configure your API key in settings.';
  
  return summary || demoMessage;
}

// Generate quiz using AI
async function generateQuiz(sessionData, questionCount = 5) {
  const content = sessionData.transcript || sessionData.content || '';
  
  if (!content) {
    return { questions: [] };
  }

  try {
    const cfg = await loadConfig();
    const storageKeys = cfg.storage.keys;
    const result = await chrome.storage.local.get([storageKeys.apiKey, storageKeys.apiProvider]);
    const apiKey = result[storageKeys.apiKey];
    const provider = result[storageKeys.apiProvider] || cfg.api.defaultProvider;

    if (apiKey) {
      // Use AI API if key is configured
      return await generateQuizWithAPI(content, apiKey, questionCount, provider);
    } else {
      // Fallback to demo mode
      return generateQuizDemo(content, questionCount, cfg);
    }
  } catch (error) {
    console.error('Error generating quiz:', error);
    // Fallback to demo mode on error
    const cfg = await loadConfig();
    return generateQuizDemo(content, questionCount, cfg);
  }
}

// Generate quiz with AI API
async function generateQuizWithAPI(content, apiKey, questionCount, provider = 'gemini') {
  const cfg = await loadConfig();
  const providerConfig = cfg.api.providers[provider];
  
  if (!providerConfig) {
    throw new Error('Unsupported API provider');
  }

  const contentLimit = cfg.extension.contentLimit || 30000;
  const promptTemplate = cfg.prompts.quiz.user;
  const prompt = promptTemplate
    .replace('{count}', questionCount)
    .replace('{content}', content.substring(0, contentLimit));

  if (provider === 'gemini') {
    return await generateQuizWithGemini(content, apiKey, prompt, providerConfig);
  } else if (provider === 'openai') {
    return await generateQuizWithOpenAI(content, apiKey, prompt, providerConfig);
  } else {
    throw new Error('Unsupported API provider');
  }
}

// Generate quiz with Gemini 2.0 Flash (FREE)
async function generateQuizWithGemini(content, apiKey, prompt, providerConfig) {
  const cfg = await loadConfig();
  const systemPrompt = cfg.prompts.quiz.system;
  const fullPrompt = `${systemPrompt}\n\n${prompt}`;

  const headers = {
    'Content-Type': 'application/json'
  };
  headers[providerConfig.apiKeyHeader] = apiKey;

  const generationConfig = {
    ...providerConfig.generationConfig,
    maxOutputTokens: providerConfig.generationConfig.maxOutputTokensQuiz
  };

  const response = await fetch(providerConfig.endpoint, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify({
      contents: [{
        parts: [{
          text: fullPrompt
        }]
      }],
      generationConfig: generationConfig
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'Gemini API request failed');
  }

  const data = await response.json();
  const responseText = data.candidates[0].content.parts[0].text;
  
  try {
    // Try to parse JSON directly
    return JSON.parse(responseText);
  } catch (e) {
    // Try to extract JSON from markdown code blocks
    const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1]);
    }
    // Try to find JSON object in the response
    const jsonObjectMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonObjectMatch) {
      return JSON.parse(jsonObjectMatch[0]);
    }
    throw new Error('Failed to parse JSON response from Gemini');
  }
}

// Generate quiz with OpenAI (fallback)
async function generateQuizWithOpenAI(content, apiKey, prompt, providerConfig) {
  const cfg = await loadConfig();
  const systemPrompt = cfg.prompts.quiz.system;
  
  const headers = {
    'Content-Type': 'application/json'
  };
  const authPrefix = providerConfig.authPrefix || 'Bearer ';
  headers[providerConfig.apiKeyHeader] = authPrefix + apiKey;

  const response = await fetch(providerConfig.endpoint, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify({
      model: providerConfig.model,
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: providerConfig.generationConfig.temperature,
      max_tokens: providerConfig.generationConfig.maxTokensQuiz,
      response_format: { type: 'json_object' }
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'API request failed');
  }

  const data = await response.json();
  const responseText = data.choices[0].message.content;
  
  try {
    return JSON.parse(responseText);
  } catch (e) {
    // Try to extract JSON from markdown code blocks
    const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[1]);
    }
    throw new Error('Failed to parse JSON response');
  }
}

// Demo mode quiz generation
function generateQuizDemo(content, questionCount, cfg) {
  const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 20);
  const questions = [];
  const demoMessage = cfg?.ui?.messages?.demoQuiz || 'Demo Mode: Configure your API key in settings for AI-powered quiz generation.';

  for (let i = 0; i < Math.min(questionCount, sentences.length); i++) {
    const sentence = sentences[i].trim();
    questions.push({
      id: `q${i + 1}`,
      question: `What is mentioned about: "${sentence.substring(0, 50)}..."?`,
      options: [
        sentence.substring(0, Math.min(100, sentence.length)),
        'This is a demo option',
        'Another demo option',
        'Yet another demo option'
      ],
      correctAnswer: 0,
      explanation: sentence
    });
  }

  if (questions.length === 0) {
    questions.push({
      id: 'q1',
      question: demoMessage,
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctAnswer: 0,
      explanation: 'This is a demo quiz. Enable AI features by adding your API key in settings.'
    });
  }

  return { questions };
}

