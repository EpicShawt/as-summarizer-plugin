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
  console.log('AS\'s Summarizer installed');
  // Initialize storage - only store API key, no session data
  const existing = await chrome.storage.local.get(['apiKey', 'apiProvider']);
  // Set default API key if not already set (user provided new key)
  const defaultApiKey = 'AIzaSyAosk-t-ke2fwHvEXhaqFPpWRuD4bhQDfc';
  chrome.storage.local.set({
    apiKey: existing.apiKey || defaultApiKey,
    apiProvider: existing.apiProvider || cfg.api.defaultProvider || 'gemini'
  });
  console.log('Default API key set:', defaultApiKey.substring(0, 20) + '...');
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
  } else if (request.action === 'generateSummaryRealTime') {
    // Real-time summary generation (no storage)
    generateSummaryRealTime(request.content, request.transcript).then(summary => {
      sendResponse({ summary });
    });
    return true;
  } else if (request.action === 'generateQuizRealTime') {
    // Real-time quiz generation (no storage)
    generateQuizRealTime(request.content, request.transcript, request.count).then(quiz => {
      sendResponse({ quiz });
    });
    return true;
  } else if (request.action === 'generateQuizFromSummary') {
    // Generate quiz from summary
    generateQuizFromSummary(request.summary, request.count).then(quiz => {
      sendResponse({ quiz });
    }).catch(error => {
      sendResponse({ error: error.message });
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
  // Prioritize transcript over regular content for better summaries
  let content = '';
  let sourceType = '';
  
  if (sessionData.transcript && sessionData.transcript.trim().length > 50) {
    content = sessionData.transcript;
    sourceType = 'transcript';
  } else if (sessionData.content && sessionData.content.trim().length > 50) {
    content = sessionData.content;
    sourceType = 'page content';
  }
  
  if (!content) {
    return 'No content available to summarize. Please ensure you have started a session and there is content or transcripts available on the page.';
  }
  
  // Log what we're using (for debugging)
  console.log(`Generating summary from ${sourceType} (${content.length} characters)`);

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
  
  // Enhanced prompt to ensure at least 50 words and focus on content only
  const enhancedPrompt = `${systemPrompt}\n\n${prompt}\n\nCRITICAL REMINDER: The summary must be at least 50 words long. Summarize ONLY the topics, discussions, ideas, and content that was talked about in the meeting. DO NOT include meeting IDs, phone numbers, call-in information, meeting setup details, or any metadata. Focus exclusively on what was discussed and talked about.`;
  
  console.log('📡 [GEMINI API REQUEST]');
  console.log('Endpoint:', providerConfig.endpoint);
  console.log('Prompt length:', enhancedPrompt.length);
  console.log('Content length being sent:', content.length);
  console.log('Max output tokens:', providerConfig.generationConfig?.maxOutputTokens || providerConfig.maxOutputTokensSummary || 1024);
  console.log('API Key (first 20 chars):', apiKey ? apiKey.substring(0, 20) + '...' : 'N/A');

  const headers = {
    'Content-Type': 'application/json'
  };
  headers[providerConfig.apiKeyHeader] = apiKey;

  // Use maxOutputTokens from generationConfig, or fallback to maxOutputTokensSummary, or default to 1024
  const maxTokens = providerConfig.generationConfig?.maxOutputTokens || 
                    providerConfig.maxOutputTokensSummary || 
                    1024;
  
  const generationConfig = {
    ...providerConfig.generationConfig,
    maxOutputTokens: Math.max(maxTokens, 512) // Ensure at least 512 tokens for 50+ words
  };
  
  // Remove any invalid fields
  delete generationConfig.maxOutputTokensSummary;
  delete generationConfig.maxOutputTokensQuiz;

  const requestBody = {
    contents: [{
      parts: [{
        text: enhancedPrompt
      }]
    }],
    generationConfig: generationConfig
  };

  console.log('📤 Sending request to Gemini API...');
  console.log('🕐 Request timestamp:', new Date().toISOString());
  console.log('📝 [TRANSCRIBED TEXT SENT TO GEMINI]');
  console.log('Full transcribed text being sent:', content);
  console.log('Full prompt being sent:', enhancedPrompt);
  console.log('Request body:', JSON.stringify(requestBody, null, 2));

  const response = await fetch(providerConfig.endpoint, {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(requestBody)
  });

  console.log('📥 Response status:', response.status, response.statusText);
  console.log('✅ [TRANSCRIBED TEXT SENT TO GEMINI - CONFIRMED]');
  console.log('Final transcribed text that was sent:', content);
  console.log('📥 Response headers:', Object.fromEntries(response.headers.entries()));

  if (!response.ok) {
    const errorText = await response.text();
    console.error('❌ [GEMINI API ERROR]');
    console.error('Status:', response.status);
    console.error('Error text:', errorText);
    try {
      const error = await response.json();
      throw new Error(error.error?.message || 'Gemini API request failed');
    } catch (e) {
      throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
    }
  }

  const data = await response.json();
  console.log('✅ [GEMINI API RESPONSE RECEIVED]');
  console.log('Response structure:', Object.keys(data));
  
  if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0]) {
    const summary = data.candidates[0].content.parts[0].text;
    const wordCount = summary.split(/\s+/).length;
    console.log('✅ Summary received from GEMINI');
    console.log('Summary word count:', wordCount);
    console.log('Summary length (chars):', summary.length);
    console.log('Summary preview:', summary.substring(0, 300));
    
    // If summary is less than 50 words, try to enhance it
    if (wordCount < 50) {
      console.warn('⚠️ Summary is less than 50 words (' + wordCount + '), requesting extended version...');
      // Request a more detailed summary
      const extendedPrompt = `${enhancedPrompt}\n\nThe previous summary was too brief. Please provide a more detailed summary that expands on the key points and includes additional context. The summary must be at least 50 words. Remember: Summarize ONLY what was discussed and talked about in the meeting. DO NOT include meeting IDs, phone numbers, or meeting metadata.`;
      
      const extendedRequest = {
        contents: [{
          parts: [{
            text: extendedPrompt
          }]
        }],
        generationConfig: {
          ...generationConfig,
          maxOutputTokens: 1024 // Increase token limit for longer summary
        }
      };
      
      // Remove invalid fields from extended request too
      delete extendedRequest.generationConfig.maxOutputTokensSummary;
      delete extendedRequest.generationConfig.maxOutputTokensQuiz;
      
      console.log('🔄 Requesting extended summary from Gemini...');
      console.log('📝 [EXTENDED TRANSCRIBED TEXT SENT TO GEMINI]');
      console.log('Extended transcribed text being sent:', content);
      console.log('Extended prompt being sent:', extendedPrompt);
      console.log('Extended request body:', JSON.stringify(extendedRequest, null, 2));
      
      const extendedResponse = await fetch(providerConfig.endpoint, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(extendedRequest)
      });
      
      console.log('✅ [EXTENDED TRANSCRIBED TEXT SENT TO GEMINI - CONFIRMED]');
      console.log('Final extended transcribed text that was sent:', content);
      
      if (extendedResponse.ok) {
        const extendedData = await extendedResponse.json();
        if (extendedData.candidates && extendedData.candidates[0] && extendedData.candidates[0].content && extendedData.candidates[0].content.parts && extendedData.candidates[0].content.parts[0]) {
          const extendedSummary = extendedData.candidates[0].content.parts[0].text;
          const extendedWordCount = extendedSummary.split(/\s+/).length;
          console.log('✅ Extended summary received from GEMINI');
          console.log('Extended summary word count:', extendedWordCount);
          console.log('Extended summary preview:', extendedSummary.substring(0, 300));
          return extendedSummary;
        }
      } else {
        console.warn('⚠️ Extended summary request failed, using original summary');
      }
    }
    
    console.log('✅ Final summary from GEMINI (word count: ' + wordCount + ')');
    return summary;
  } else {
    console.error('❌ Invalid response structure from Gemini API');
    console.error('Response data:', JSON.stringify(data).substring(0, 500));
    throw new Error('Invalid response from Gemini API');
  }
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
  // Prioritize transcript over regular content for better quiz questions
  let content = '';
  let sourceType = '';
  
  if (sessionData.transcript && sessionData.transcript.trim().length > 50) {
    content = sessionData.transcript;
    sourceType = 'transcript';
  } else if (sessionData.content && sessionData.content.trim().length > 50) {
    content = sessionData.content;
    sourceType = 'page content';
  }
  
  if (!content) {
    return { questions: [] };
  }
  
  // Log what we're using (for debugging)
  console.log(`Generating quiz from ${sourceType} (${content.length} characters)`);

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

  // Use maxOutputTokens from generationConfig, or fallback to maxOutputTokensQuiz, or default to 2048
  const maxTokens = providerConfig.generationConfig?.maxOutputTokens || 
                    providerConfig.maxOutputTokensQuiz || 
                    2048;

  const generationConfig = {
    ...providerConfig.generationConfig,
    maxOutputTokens: maxTokens
  };
  
  // Remove any invalid fields
  delete generationConfig.maxOutputTokensSummary;
  delete generationConfig.maxOutputTokensQuiz;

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

// Simple transcript cleaner - remove basic UI elements only
function cleanTranscript(text) {
  if (!text) return '';
  
  // Simple removal of common UI/system messages
  const patterns = [
    /participants?\s+from\s+outside/gi,
    /joined\s+by\s+phone/gi,
    /meeting\s+id/gi,
    /room\s+number/gi,
    /turn\s+on|turn\s+off/gi,
    /mute|unmute/gi,
  ];
  
  let cleaned = text;
  patterns.forEach(pattern => {
    cleaned = cleaned.replace(pattern, '');
  });
  
  return cleaned.trim();
}

// Generate quiz from summary
async function generateQuizFromSummary(summary, questionCount = 5) {
  console.log('📊 [GENERATING QUIZ FROM SUMMARY]');
  console.log('Summary length:', summary ? summary.length : 0);
  console.log('Summary preview:', summary ? summary.substring(0, 300) : 'N/A');
  console.log('Question count:', questionCount);
  
  if (!summary || summary.trim().length < 50) {
    throw new Error('Summary is too short to generate a quiz. Please generate a summary first.');
  }

  try {
    const cfg = await loadConfig();
    const storageKeys = cfg.storage.keys;
    const result = await chrome.storage.local.get([storageKeys.apiKey, storageKeys.apiProvider]);
    let apiKey = result[storageKeys.apiKey];
    const provider = result[storageKeys.apiProvider] || cfg.api.defaultProvider;

    // Use default API key if not set
    if (!apiKey) {
      apiKey = 'AIzaSyAosk-t-ke2fwHvEXhaqFPpWRuD4bhQDfc';
      console.log('⚠️ Using default API key');
    }

    console.log('🔑 API Provider:', provider);
    console.log('🔑 API Key (first 20 chars):', apiKey ? apiKey.substring(0, 20) + '...' : 'N/A');

    if (apiKey) {
      console.log('🚀 Sending quiz generation request to API...');
      const quiz = await generateQuizWithAPI(summary, apiKey, questionCount, provider);
      console.log('✅ [QUIZ RECEIVED FROM API]');
      console.log('Quiz:', quiz);
      return quiz;
    } else {
      throw new Error('No API key configured. Please set your API key in settings.');
    }
  } catch (error) {
    console.error('❌ [QUIZ GENERATION ERROR]', error);
    throw error;
  }
}

// Real-time summary generation (no storage)
async function generateSummaryRealTime(content, transcript) {
  // Log the transcribed text object
  console.log('📝 [TRANSCRIBED TEXT OBJECT]');
  console.log('Full transcript object:', {
    content: content || null,
    transcript: transcript || null,
    contentLength: content ? content.length : 0,
    transcriptLength: transcript ? transcript.length : 0
  });
  console.log('Full content text:', content);
  console.log('Full transcript text:', transcript);
  
  // Simple cleaning
  let cleanedTranscript = transcript ? cleanTranscript(transcript) : '';
  let cleanedContent = content ? cleanTranscript(content) : '';
  
  // Use transcript if available, otherwise use content
  const textToSummarize = (cleanedTranscript && cleanedTranscript.trim().length > 50) ? cleanedTranscript : cleanedContent;
  
  console.log('📤 [SENDING TO API]');
  console.log('Content being sent (full):', textToSummarize);
  console.log('Content length:', textToSummarize ? textToSummarize.length : 0);
  
  if (!textToSummarize || textToSummarize.trim().length < 50) {
    const errorMsg = 'No content available to summarize. Please ensure the page has content or video transcripts are enabled.';
    console.error('❌ [SUMMARY ERROR]', errorMsg);
    return errorMsg;
  }

  try {
    const cfg = await loadConfig();
    const storageKeys = cfg.storage.keys;
    const result = await chrome.storage.local.get([storageKeys.apiKey, storageKeys.apiProvider]);
    let apiKey = result[storageKeys.apiKey];
    const provider = result[storageKeys.apiProvider] || cfg.api.defaultProvider;

    // Use default API key if not set (the one user provided)
    if (!apiKey) {
      apiKey = 'AIzaSyAosk-t-ke2fwHvEXhaqFPpWRuD4bhQDfc';
      console.log('⚠️ Using default API key');
    }

    console.log('🔑 API Provider:', provider);
    console.log('🔑 API Key (first 20 chars):', apiKey ? apiKey.substring(0, 20) + '...' : 'N/A');

    if (apiKey) {
      console.log('🚀 Sending request to API...');
      const summary = await generateSummaryWithAPI(textToSummarize, apiKey, provider);
      console.log('✅ [SUMMARY RECEIVED FROM GEMINI]');
      console.log('Summary length:', summary ? summary.length : 0);
      console.log('Summary word count:', summary ? summary.split(/\s+/).length : 0);
      console.log('Summary preview:', summary ? summary.substring(0, 200) : 'N/A');
      return summary;
    } else {
      console.warn('⚠️ No API key - using demo mode');
      // Demo mode
      const sentences = textToSummarize.split(/[.!?]+/).filter(s => s.trim().length > 0);
      const summaryLength = Math.min(5, Math.ceil(sentences.length / 3));
      return sentences.slice(0, summaryLength).join('. ') + '.';
    }
  } catch (error) {
    console.error('❌ [SUMMARY ERROR]', error);
    throw error;
  }
}

// Real-time quiz generation (no storage)
async function generateQuizRealTime(content, transcript, questionCount = 5) {
  // Use transcript if available, otherwise use content
  const textToQuiz = (transcript && transcript.trim().length > 50) ? transcript : content;
  
  if (!textToQuiz || textToQuiz.trim().length < 50) {
    return { questions: [] };
  }

  try {
    const cfg = await loadConfig();
    const storageKeys = cfg.storage.keys;
    const result = await chrome.storage.local.get([storageKeys.apiKey, storageKeys.apiProvider]);
    let apiKey = result[storageKeys.apiKey];
    const provider = result[storageKeys.apiProvider] || cfg.api.defaultProvider;

    // Use default API key if not set (the one user provided)
    if (!apiKey) {
      apiKey = 'AIzaSyAosk-t-ke2fwHvEXhaqFPpWRuD4bhQDfc';
    }

    if (apiKey) {
      return await generateQuizWithAPI(textToQuiz, apiKey, questionCount, provider);
    } else {
      // Demo mode
      const sentences = textToQuiz.split(/[.!?]+/).filter(s => s.trim().length > 20);
      const questions = [];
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
      return { questions: questions.length > 0 ? questions : [{ id: 'q1', question: 'Demo Mode: Configure your API key in settings for AI-powered quiz generation.', options: ['Option A', 'Option B', 'Option C', 'Option D'], correctAnswer: 0, explanation: 'This is a demo quiz.' }] };
    }
  } catch (error) {
    console.error('Error generating quiz:', error);
    throw error;
  }
}

