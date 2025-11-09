// Popup script for AS's Summarizer

let currentSession = null;
let currentQuiz = null;
let polls = [];
let currentSummary = null; // Store the current summary for poll generation
let sessionDurationInterval = null;
let config = null;

// Load config
async function loadConfig() {
  if (config) return config;
  
  try {
    const response = await fetch(chrome.runtime.getURL('config.json'));
    config = await response.json();
    return config;
  } catch (error) {
    console.error('Failed to load config.json:', error);
    // Fallback config
    config = {
      api: { defaultProvider: 'gemini', providers: {} },
      extension: { defaultQuestionCount: 5, minQuestionCount: 1, maxQuestionCount: 20 },
      ui: { messages: {}, placeholders: {}, labels: {} },
      storage: { keys: { apiKey: 'apiKey', apiProvider: 'apiProvider' } }
    };
    return config;
  }
}

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  await loadConfig();
  initializePopup();
  setupEventListeners();
  loadHistory();
  loadPolls();
  updateUIFromConfig();
});

// Initialize popup state
async function initializePopup() {
  const result = await chrome.storage.local.get(['currentSession', 'sessions', 'polls']);
  
  if (result.currentSession && result.sessions) {
    const session = result.sessions.find(s => s.id === result.currentSession);
    if (session) {
      currentSession = session;
      updateSessionUI();
      if (session.summary) {
        displaySummary(session.summary);
      }
      if (session.quiz) {
        displayQuiz(session.quiz);
      }
    }
  }

  if (result.polls) {
    polls = result.polls;
    displayPolls();
  }

  // Check if session is active
  checkActiveSession();
}

// Setup event listeners
function setupEventListeners() {
  // Tab switching
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;
      switchTab(tabName);
    });
  });

  // Session controls - check if buttons exist (they might be removed in real-time mode)
  const startBtn = document.getElementById('startSessionBtn');
  const stopBtn = document.getElementById('stopSessionBtn');
  const refreshBtn = document.getElementById('refreshBtn');
  
  if (startBtn) startBtn.addEventListener('click', startSession);
  if (stopBtn) stopBtn.addEventListener('click', stopSession);
  if (refreshBtn) refreshBtn.addEventListener('click', refreshSession);

  // Summary
  document.getElementById('generateSummaryBtn').addEventListener('click', generateSummary);

  // Quiz
  document.getElementById('generateQuizBtn').addEventListener('click', generateQuiz);

  // Polls
  document.getElementById('addOptionBtn').addEventListener('click', addPollOption);
  document.getElementById('createPollBtn').addEventListener('click', createPoll);

  // Settings - with error handling
  const settingsBtn = document.getElementById('settingsBtn');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');
  
  if (settingsBtn) {
    settingsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      console.log('Settings button clicked');
      openSettings();
    });
  } else {
    console.error('Settings button not found!');
  }
  
  if (closeSettingsBtn) {
    closeSettingsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      closeSettings();
    });
  } else {
    console.error('Close settings button not found!');
  }
  
  if (saveSettingsBtn) {
    saveSettingsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      saveSettings();
    });
  } else {
    console.error('Save settings button not found!');
  }

  // Load settings on initialization
  loadSettings();
}

// Tab switching
function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.classList.remove('active');
  });
  document.querySelectorAll('.tab-content').forEach(content => {
    content.classList.remove('active');
  });

  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(`${tabName}Tab`).classList.add('active');
}

// Remove session controls - using real-time mode instead
// Start session function removed - not needed for real-time mode

// Start session (deprecated - kept for compatibility)
async function startSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab || !tab.id) {
    alert('Unable to access the current tab. Please try again.');
    return;
  }
  
  // Check if we can inject scripts (some pages like chrome:// are restricted)
  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://')) {
    alert('This extension cannot run on Chrome internal pages. Please navigate to a regular website.');
    return;
  }
  
  // Inject content script if not already injected
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });
    // Wait for script to initialize
    await new Promise(resolve => setTimeout(resolve, 200));
  } catch (error) {
    // Content script might already be injected or page might not allow injection
    console.log('Content script injection note:', error.message);
    // Try to proceed anyway - script might already be loaded
  }
  
  // Send message with timeout
  try {
    const response = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Timeout: Content script did not respond'));
      }, 3000);
      
      chrome.tabs.sendMessage(tab.id, { action: 'startRecording' }, (response) => {
        clearTimeout(timeout);
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
    
    if (response && response.success) {
      currentSession = {
        id: response.sessionId,
        url: tab.url,
        title: tab.title,
        timestamp: Date.now(),
        startTime: Date.now()
      };

      const cfg = await loadConfig();
      document.getElementById('startSessionBtn').disabled = true;
      document.getElementById('stopSessionBtn').disabled = false;
      const recordingMsg = cfg.ui.messages.recording || 'Recording...';
      document.getElementById('sessionStatus').textContent = recordingMsg;
      document.getElementById('sessionStatus').style.color = '#28a745';

      startDurationTimer();

      await saveSession();
      updateSessionUI();
    } else {
      alert('Failed to start session. The content script may not be loaded. Please refresh the page and try again.');
    }
  } catch (error) {
    console.error('Error starting session:', error);
    alert('Failed to start session: ' + error.message + '\n\nPlease refresh the page and try again.');
  }
}

// Stop session
async function stopSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab || !tab.id) {
    return;
  }
  
  try {
    const response = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Timeout'));
      }, 2000);
      
      chrome.tabs.sendMessage(tab.id, { action: 'stopRecording' }, (response) => {
        clearTimeout(timeout);
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });
    
    if (response && response.success) {
      const cfg = await loadConfig();
      document.getElementById('startSessionBtn').disabled = false;
      document.getElementById('stopSessionBtn').disabled = true;
      const stoppedMsg = cfg.ui.messages.sessionStopped || 'Session ended';
      document.getElementById('sessionStatus').textContent = stoppedMsg;
      document.getElementById('sessionStatus').style.color = '#666';

      stopDurationTimer();
      await refreshSession();
    }
  } catch (error) {
    console.error('Error stopping session:', error);
    // Still update UI even if message fails
    const cfg = await loadConfig();
    document.getElementById('startSessionBtn').disabled = false;
    document.getElementById('stopSessionBtn').disabled = true;
    const stoppedMsg = cfg.ui.messages.sessionStopped || 'Session ended';
    document.getElementById('sessionStatus').textContent = stoppedMsg;
    document.getElementById('sessionStatus').style.color = '#666';
    stopDurationTimer();
  }
}

// Refresh session data
async function refreshSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab || !tab.id) {
    return;
  }
  
  try {
    chrome.tabs.sendMessage(tab.id, { action: 'getCurrentSessionData' }, async (response) => {
      if (chrome.runtime.lastError) {
        console.log('Could not refresh session:', chrome.runtime.lastError.message);
        return;
      }
      if (response && response.data) {
        currentSession = response.data;
        await saveSession();
        updateSessionUI();
      }
    });
  } catch (error) {
    console.error('Error refreshing session:', error);
  }
}

// Check active session
async function checkActiveSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab || !tab.id) {
    return;
  }
  
  // Skip check for Chrome internal pages
  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://')) {
    return;
  }
  
  try {
    chrome.tabs.sendMessage(tab.id, { action: 'getCurrentSessionData' }, (response) => {
      if (chrome.runtime.lastError) {
        // Content script not loaded yet, that's okay
        return;
      }
      if (response && response.data && response.data.id) {
        currentSession = response.data;
        document.getElementById('startSessionBtn').disabled = true;
        document.getElementById('stopSessionBtn').disabled = false;
        document.getElementById('sessionStatus').textContent = 'Recording...';
        document.getElementById('sessionStatus').style.color = '#28a745';
        startDurationTimer();
        updateSessionUI();
      }
    });
  } catch (e) {
    // Content script not available - this is normal for some pages
    console.log('Session check:', e.message);
  }
}

// Start duration timer
function startDurationTimer() {
  if (sessionDurationInterval) {
    clearInterval(sessionDurationInterval);
  }

  sessionDurationInterval = setInterval(() => {
    if (currentSession && currentSession.startTime) {
      const duration = Math.floor((Date.now() - currentSession.startTime) / 1000);
      updateDuration(duration);
    }
  }, 1000);
}

// Stop duration timer
function stopDurationTimer() {
  if (sessionDurationInterval) {
    clearInterval(sessionDurationInterval);
    sessionDurationInterval = null;
  }
}

// Update duration display
function updateDuration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  
  const timeString = hours > 0
    ? `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    : `${minutes}:${secs.toString().padStart(2, '0')}`;
  
  document.getElementById('sessionDuration').textContent = timeString;
}

// Update session UI
function updateSessionUI() {
  if (currentSession) {
    if (currentSession.duration) {
      updateDuration(currentSession.duration);
    }
  }
}

// Save session
async function saveSession() {
  if (!currentSession) return;

  chrome.runtime.sendMessage({
    action: 'saveSessionData',
    data: currentSession
  });
}

// Generate summary (REAL-TIME - no storage)
async function generateSummary() {
  const cfg = await loadConfig();
  const summaryContent = document.getElementById('summaryContent');
  const generatingMsg = cfg.ui.messages.generatingSummary || 'Generating summary...';
  summaryContent.innerHTML = `<div class="loading"><div class="spinner"></div><p>${generatingMsg}...</p></div>`;

  try {
    // Get current tab and capture content in real-time
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab || !tab.id) {
      alert('Unable to access the current tab. Please try again.');
      return;
    }

    // Inject content script and get current content
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (e) {
      // Script might already be injected
    }

    // Get fresh content from page
    const contentResponse = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Timeout: Content script did not respond. Please refresh the page and try again.'));
      }, 5000);
      
      chrome.tabs.sendMessage(tab.id, { action: 'getCurrentContent' }, (response) => {
        clearTimeout(timeout);
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(response);
        }
      });
    });

    // Check for Google Meet
    const isGoogleMeet = tab.url && /(^|\.)meet\.google\./.test(tab.url);
    
    if (isGoogleMeet) {
      // For Google Meet, we need transcript
      if (!contentResponse || !contentResponse.transcript || contentResponse.transcript.trim().length < 20) {
        alert('⚠️ No Google Meet transcript found!\n\nPlease ensure:\n1. You are in an active Google Meet call\n2. Live captions are ENABLED (Click "More options" → "Turn on captions" or press Ctrl+Shift+C)\n3. Someone is speaking (captions appear at bottom of screen)\n4. Wait a few seconds after someone speaks\n\nThen try again.');
        console.log('Google Meet detected but no transcript found. Content:', contentResponse);
        return;
      }
      console.log('Google Meet transcript found:', contentResponse.transcript.substring(0, 200));
    } else {
      // For other pages, check content
      if (!contentResponse || (!contentResponse.content && !contentResponse.transcript)) {
        alert('No content available. Please ensure the page has content or video transcripts are enabled.');
        return;
      }
    }

    // Generate summary directly (real-time, no storage)
    // For Google Meet, prioritize transcript; for others, use content or transcript
    const textToSummarize = isGoogleMeet 
      ? (contentResponse.transcript || '')
      : (contentResponse.transcript || contentResponse.content || '');
    
    if (!textToSummarize || textToSummarize.trim().length < 20) {
      alert('No content available to summarize. Please ensure content or transcripts are available.');
      return;
    }
    
    console.log('🔄 [POPUP] Sending summary request to background script');
    console.log('📊 Data being sent:');
    console.log('  - Content length:', (contentResponse.content || '').length);
    console.log('  - Transcript length:', (contentResponse.transcript || '').length);
    console.log('  - Text to summarize length:', textToSummarize.length);
    console.log('  - Text preview (first 300 chars):', textToSummarize.substring(0, 300));
    console.log('  - Is Google Meet:', isGoogleMeet);
    
    chrome.runtime.sendMessage({
      action: 'generateSummaryRealTime',
      content: contentResponse.content || '',
      transcript: contentResponse.transcript || textToSummarize
    }, (response) => {
      console.log('📥 [POPUP] Response received from background script');
      if (response && response.summary) {
        console.log('✅ Summary received successfully');
        console.log('Summary length:', response.summary.length);
        console.log('Summary word count:', response.summary.split(/\s+/).length);
        console.log('Summary preview:', response.summary.substring(0, 300));
        console.log('✅ Summary is from GEMINI API');
        displaySummary(response.summary);
      } else {
        console.error('❌ No summary in response');
        console.error('Response:', response);
        const placeholder = cfg.ui.placeholders.summary || 'Failed to generate summary. Please try again.';
        summaryContent.innerHTML = `<p class="placeholder">${placeholder}</p>`;
      }
    });
  } catch (error) {
    console.error('Error:', error);
    summaryContent.innerHTML = '<p class="placeholder">Error: ' + error.message + '</p>';
  }
}

// Display summary
function displaySummary(summary) {
  const summaryContent = document.getElementById('summaryContent');
  summaryContent.innerHTML = `<div class="summary-text">${summary.replace(/\n/g, '<br>')}</div>`;
  // Store summary for poll generation
  currentSummary = summary;
  console.log('✅ Summary stored for poll generation');
}

// Generate quiz (from summary)
async function generateQuiz() {
  const cfg = await loadConfig();
  const questionCount = parseInt(document.getElementById('questionCount').value) || cfg.extension.defaultQuestionCount || 5;
  const quizContent = document.getElementById('quizContent');
  const generatingMsg = cfg.ui.messages.generatingQuiz || 'Generating quiz...';
  quizContent.innerHTML = `<div class="loading"><div class="spinner"></div><p>${generatingMsg}</p></div>`;

  // Check if summary is available
  if (!currentSummary || currentSummary.trim().length < 50) {
    alert('No summary available. Please generate a summary first from the Summary tab.');
    quizContent.innerHTML = '<p class="placeholder">Please generate a summary first, then generate a quiz.</p>';
    return;
  }

  try {
    console.log('🔄 [POPUP] Generating quiz from summary');
    console.log('Summary length:', currentSummary.length);
    console.log('Summary preview:', currentSummary.substring(0, 200));
    console.log('Question count:', questionCount);
    
    chrome.runtime.sendMessage({
      action: 'generateQuizFromSummary',
      summary: currentSummary,
      count: questionCount
    }, (response) => {
      if (response && response.quiz) {
        console.log('✅ Quiz generated successfully');
        console.log('Quiz:', response.quiz);
        displayQuiz(response.quiz);
      } else {
        console.error('❌ No quiz in response');
        console.error('Response:', response);
        const placeholder = cfg.ui.placeholders.quiz || 'Failed to generate quiz. Please try again.';
        quizContent.innerHTML = `<p class="placeholder">${placeholder}</p>`;
      }
    });
  } catch (error) {
    console.error('Error generating quiz:', error);
    quizContent.innerHTML = '<p class="placeholder">Error: ' + error.message + '</p>';
  }
}

// Display quiz
function displayQuiz(quiz) {
  const quizContent = document.getElementById('quizContent');
  const quizResults = document.getElementById('quizResults');
  quizResults.classList.add('hidden');
  quizResults.innerHTML = '';

  if (!quiz.questions || quiz.questions.length === 0) {
    quizContent.innerHTML = '<p class="placeholder">No questions generated.</p>';
    return;
  }

  let html = '';
  quiz.questions.forEach((question, index) => {
    html += `
      <div class="quiz-question" data-question-id="${question.id}">
        <h3>Question ${index + 1}: ${question.question}</h3>
        <ul class="quiz-options">
          ${question.options.map((option, optIndex) => `
            <li class="quiz-option" data-option="${optIndex}">
              ${option}
            </li>
          `).join('')}
        </ul>
        <div class="quiz-explanation hidden" id="explanation-${question.id}">
          <strong>Explanation:</strong> ${question.explanation || 'No explanation available.'}
        </div>
      </div>
    `;
  });

  quizContent.innerHTML = html;

  // Add click handlers for quiz options
  quizContent.querySelectorAll('.quiz-option').forEach(option => {
    option.addEventListener('click', function() {
      handleQuizAnswer(this, quiz);
    });
  });
}

// Handle quiz answer
function handleQuizAnswer(optionElement, quiz) {
  const questionElement = optionElement.closest('.quiz-question');
  const questionId = questionElement.dataset.questionId;
  const selectedOption = parseInt(optionElement.dataset.option);
  
  const question = quiz.questions.find(q => q.id === questionId);
  if (!question) return;

  // Disable all options in this question
  questionElement.querySelectorAll('.quiz-option').forEach(opt => {
    opt.style.pointerEvents = 'none';
    opt.classList.remove('selected');
  });

  // Mark selected option
  optionElement.classList.add('selected');

  // Check answer
  const isCorrect = selectedOption === question.correctAnswer;
  optionElement.classList.add(isCorrect ? 'correct' : 'incorrect');

  // Mark correct answer
  const correctOption = questionElement.querySelector(`[data-option="${question.correctAnswer}"]`);
  if (!isCorrect && correctOption) {
    correctOption.classList.add('correct');
  }

  // Show explanation
  const explanation = document.getElementById(`explanation-${questionId}`);
  if (explanation) {
    explanation.classList.remove('hidden');
  }

  // Check if all questions answered
  checkQuizCompletion(quiz);
}

// Check quiz completion
function checkQuizCompletion(quiz) {
  const allAnswered = quiz.questions.every(question => {
    const questionElement = document.querySelector(`[data-question-id="${question.id}"]`);
    return questionElement && questionElement.querySelector('.quiz-option.selected');
  });

  if (allAnswered) {
    showQuizResults(quiz);
  }
}

// Show quiz results
function showQuizResults(quiz) {
  const quizResults = document.getElementById('quizResults');
  let correctCount = 0;

  quiz.questions.forEach(question => {
    const questionElement = document.querySelector(`[data-question-id="${question.id}"]`);
    const selectedOption = questionElement?.querySelector('.quiz-option.selected');
    if (selectedOption && parseInt(selectedOption.dataset.option) === question.correctAnswer) {
      correctCount++;
    }
  });

  const score = Math.round((correctCount / quiz.questions.length) * 100);
  quizResults.innerHTML = `
    <h3>Quiz Results</h3>
    <div class="score">${correctCount} / ${quiz.questions.length} (${score}%)</div>
    <p>Great job! You've completed the quiz.</p>
  `;
  quizResults.classList.remove('hidden');
}

// Add poll option
function addPollOption() {
  const pollOptions = document.getElementById('pollOptions');
  const optionCount = pollOptions.children.length;
  const newOption = document.createElement('input');
  newOption.type = 'text';
  newOption.className = 'option-input';
  newOption.placeholder = `Option ${optionCount + 1}`;
  pollOptions.appendChild(newOption);
}

// Generate poll from summary
async function generatePollFromSummary() {
  if (!currentSummary || currentSummary.trim().length < 50) {
    alert('No summary available. Please generate a summary first from the Summary tab.');
    return;
  }

  const generateBtn = document.getElementById('generatePollFromSummaryBtn');
  const originalText = generateBtn.textContent;
  generateBtn.disabled = true;
  generateBtn.textContent = 'Generating...';

  try {
    console.log('🔄 [POPUP] Generating poll from summary');
    console.log('Summary length:', currentSummary.length);
    console.log('Summary preview:', currentSummary.substring(0, 200));

    chrome.runtime.sendMessage({
      action: 'generatePollFromSummary',
      summary: currentSummary
    }, (response) => {
      generateBtn.disabled = false;
      generateBtn.textContent = originalText;

      if (response && response.poll) {
        console.log('✅ Poll generated successfully');
        console.log('Poll:', response.poll);
        
        // Add the generated poll to polls list
        polls.push(response.poll);
        savePolls();
        displayPolls();
        
        // Switch to polls tab to show the generated poll
        switchTab('polls');
      } else {
        console.error('❌ No poll in response');
        alert('Failed to generate poll. Please try again.');
      }
    });
  } catch (error) {
    console.error('Error generating poll:', error);
    generateBtn.disabled = false;
    generateBtn.textContent = originalText;
    alert('Error generating poll: ' + error.message);
  }
}

// Create poll manually
async function createPoll() {
  const question = document.getElementById('pollQuestion').value.trim();
  if (!question) {
    alert('Please enter a poll question');
    return;
  }

  const options = Array.from(document.getElementById('pollOptions').querySelectorAll('.option-input'))
    .map(input => input.value.trim())
    .filter(val => val.length > 0);

  if (options.length < 2) {
    alert('Please provide at least 2 options');
    return;
  }

  const poll = {
    id: `poll_${Date.now()}`,
    question,
    options: options.map(opt => ({ text: opt, votes: 0 })),
    timestamp: Date.now()
  };

  polls.push(poll);
  await savePolls();
  displayPolls();

  // Clear form
  document.getElementById('pollQuestion').value = '';
  document.getElementById('pollOptions').innerHTML = `
    <input type="text" class="option-input" placeholder="Option 1">
    <input type="text" class="option-input" placeholder="Option 2">
  `;
}

// Display polls
function displayPolls() {
  const pollsList = document.getElementById('pollsList');
  
  if (polls.length === 0) {
    pollsList.innerHTML = '<p class="placeholder">No polls created yet...</p>';
    return;
  }

  let html = '';
  polls.forEach(poll => {
    const totalVotes = poll.options.reduce((sum, opt) => sum + opt.votes, 0);
    html += `
      <div class="poll-item">
        <div class="poll-question">${poll.question}</div>
        <ul class="poll-options">
          ${poll.options.map((option, index) => {
            const percentage = totalVotes > 0 ? Math.round((option.votes / totalVotes) * 100) : 0;
            return `
              <li class="poll-option" data-poll-id="${poll.id}" data-option-index="${index}">
                <span>${option.text}</span>
                <span class="poll-votes">${option.votes} votes (${percentage}%)</span>
              </li>
            `;
          }).join('')}
        </ul>
      </div>
    `;
  });

  pollsList.innerHTML = html;

  // Add click handlers
  pollsList.querySelectorAll('.poll-option').forEach(option => {
    option.addEventListener('click', function() {
      handlePollVote(this);
    });
  });
}

// Handle poll vote
async function handlePollVote(optionElement) {
  const pollId = optionElement.dataset.pollId;
  const optionIndex = parseInt(optionElement.dataset.optionIndex);

  const poll = polls.find(p => p.id === pollId);
  if (!poll) return;

  // Increment vote
  poll.options[optionIndex].votes++;
  
  await savePolls();
  displayPolls();
}

// Save polls
async function savePolls() {
  await chrome.storage.local.set({ polls });
}

// Load polls
async function loadPolls() {
  const result = await chrome.storage.local.get(['polls']);
  if (result.polls) {
    polls = result.polls;
    displayPolls();
  }
}

// Load history
async function loadHistory() {
  const result = await chrome.storage.local.get(['sessions']);
  const historyList = document.getElementById('historyList');

  if (!result.sessions || result.sessions.length === 0) {
    historyList.innerHTML = '<p class="placeholder">No previous sessions...</p>';
    return;
  }

  let html = '';
  result.sessions.reverse().forEach(session => {
    const date = new Date(session.timestamp);
    html += `
      <div class="history-item" data-session-id="${session.id}">
        <h3>${session.title || 'Untitled Session'}</h3>
        <div class="meta">
          ${date.toLocaleDateString()} ${date.toLocaleTimeString()} • 
          ${session.duration ? Math.floor(session.duration / 60) + ' min' : 'N/A'}
        </div>
      </div>
    `;
  });

  historyList.innerHTML = html;

  // Add click handlers
  historyList.querySelectorAll('.history-item').forEach(item => {
    item.addEventListener('click', function() {
      loadSession(this.dataset.sessionId, result.sessions);
    });
  });
}

// Load session from history
async function loadSession(sessionId, sessions) {
  const session = sessions.find(s => s.id === sessionId);
  if (!session) return;

  currentSession = session;
  await saveSession();

  if (session.summary) {
    displaySummary(session.summary);
  }
  if (session.quiz) {
    displayQuiz(session.quiz);
  }

  switchTab('summary');
  updateSessionUI();
}

// Settings
function openSettings() {
  console.log('openSettings called');
  const modal = document.getElementById('settingsModal');
  if (!modal) {
    console.error('Settings modal not found in DOM');
    alert('Settings modal not found. Please check the extension.');
    return;
  }
  
  console.log('Modal found, removing hidden class');
  modal.classList.remove('hidden');
  
  // Also ensure it's visible
  modal.style.display = 'flex';
  
  // Load settings when opening
  loadSettings();
  
  // Focus on API key input for better UX
  const apiKeyInput = document.getElementById('apiKey');
  if (apiKeyInput) {
    setTimeout(() => apiKeyInput.focus(), 100);
  }
}

function closeSettings() {
  const modal = document.getElementById('settingsModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

async function updateUIFromConfig() {
  const cfg = await loadConfig();
  
  // Update question count input
  const questionCountInput = document.getElementById('questionCount');
  if (questionCountInput && cfg.extension) {
    questionCountInput.min = cfg.extension.minQuestionCount || 1;
    questionCountInput.max = cfg.extension.maxQuestionCount || 20;
    questionCountInput.value = cfg.extension.defaultQuestionCount || 5;
  }
  
  // Update API provider dropdown
  const providerSelect = document.getElementById('apiProvider');
  const providerHelpText = document.getElementById('providerHelpText');
  if (providerSelect && cfg.api && cfg.api.providers) {
    providerSelect.innerHTML = '';
    Object.keys(cfg.api.providers).forEach(key => {
      const provider = cfg.api.providers[key];
      const option = document.createElement('option');
      option.value = key;
      option.textContent = provider.displayName;
      providerSelect.appendChild(option);
    });
    
    // Update help text with provider info
    const defaultProvider = cfg.api.providers[cfg.api.defaultProvider];
    if (defaultProvider && providerHelpText) {
      providerHelpText.textContent = `${defaultProvider.name} is ${defaultProvider.isFree ? 'free' : 'paid'} and works great for summaries and quizzes!`;
    }
  }
  
  // Update API key help text
  const apiKeyHelpText = document.getElementById('apiKeyHelpText');
  if (apiKeyHelpText && cfg.api && cfg.api.providers) {
    let helpText = '';
    Object.keys(cfg.api.providers).forEach(key => {
      const provider = cfg.api.providers[key];
      helpText += `<strong>For ${provider.name}:</strong> Get your ${provider.isFree ? 'free' : ''} API key from <a href="${provider.apiKeyUrl}" target="_blank" style="color: #667eea;">${provider.name}</a><br>`;
    });
    helpText += 'Leave empty to use demo mode (limited functionality)';
    apiKeyHelpText.innerHTML = helpText;
  }
  
  // Update labels and placeholders
  if (cfg.ui && cfg.ui.labels) {
    const labels = cfg.ui.labels;
    if (labels.questionCount && document.querySelector('label[for="questionCount"]')) {
      document.querySelector('label[for="questionCount"]').textContent = labels.questionCount;
    }
    if (labels.generateSummary && document.getElementById('generateSummaryBtn')) {
      document.getElementById('generateSummaryBtn').textContent = labels.generateSummary;
    }
    if (labels.generateQuiz && document.getElementById('generateQuizBtn')) {
      document.getElementById('generateQuizBtn').textContent = labels.generateQuiz;
    }
    if (labels.createPoll && document.getElementById('createPollBtn')) {
      document.getElementById('createPollBtn').textContent = labels.createPoll;
    }
    if (labels.addOption && document.getElementById('addOptionBtn')) {
      document.getElementById('addOptionBtn').textContent = labels.addOption;
    }
    if (labels.saveSettings && document.getElementById('saveSettingsBtn')) {
      document.getElementById('saveSettingsBtn').textContent = labels.saveSettings;
    }
  }
  
  // Update placeholders
  if (cfg.ui && cfg.ui.placeholders) {
    const placeholders = cfg.ui.placeholders;
    if (placeholders.apiKey && document.getElementById('apiKey')) {
      document.getElementById('apiKey').placeholder = placeholders.apiKey;
    }
    if (placeholders.pollQuestion && document.getElementById('pollQuestion')) {
      document.getElementById('pollQuestion').placeholder = placeholders.pollQuestion;
    }
  }
}

async function loadSettings() {
  try {
    const cfg = await loadConfig();
    const storageKeys = cfg.storage.keys;
    const result = await chrome.storage.local.get([storageKeys.apiKey, storageKeys.apiProvider]);
    
    const apiKeyInput = document.getElementById('apiKey');
    const apiProviderSelect = document.getElementById('apiProvider');
    
    if (!apiKeyInput) {
      console.error('API key input field not found in DOM');
      return;
    }
    
    if (!apiProviderSelect) {
      console.error('API provider select field not found in DOM');
      return;
    }
    
    // Load API key
    if (result[storageKeys.apiKey]) {
      apiKeyInput.value = result[storageKeys.apiKey];
    } else {
      apiKeyInput.value = '';
    }
    
    // Load API provider
    if (result[storageKeys.apiProvider]) {
      apiProviderSelect.value = result[storageKeys.apiProvider];
    } else {
      apiProviderSelect.value = cfg.api.defaultProvider || 'gemini';
    }
    
    console.log('Settings loaded successfully');
  } catch (error) {
    console.error('Error loading settings:', error);
  }
}

async function saveSettings() {
  const cfg = await loadConfig();
  const storageKeys = cfg.storage.keys;
  const apiKey = document.getElementById('apiKey').value.trim();
  const apiProvider = document.getElementById('apiProvider').value || cfg.api.defaultProvider;
  
  const providerConfig = cfg.api.providers[apiProvider];
  const providerName = providerConfig ? providerConfig.name : apiProvider;
  
  await chrome.storage.local.set({ 
    [storageKeys.apiKey]: apiKey,
    [storageKeys.apiProvider]: apiProvider
  });
  
  closeSettings();
  const savedMessage = cfg.ui.messages.settingsSaved || 'Settings saved!';
  alert(savedMessage + ' Using ' + providerName + ' as your API provider.');
}

