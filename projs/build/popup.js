// Popup script for Session Summary & Quiz Generator

let currentSession = null;
let currentQuiz = null;
let polls = [];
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

  // Session controls
  document.getElementById('startSessionBtn').addEventListener('click', startSession);
  document.getElementById('stopSessionBtn').addEventListener('click', stopSession);
  document.getElementById('refreshBtn').addEventListener('click', refreshSession);

  // Summary
  document.getElementById('generateSummaryBtn').addEventListener('click', generateSummary);

  // Quiz
  document.getElementById('generateQuizBtn').addEventListener('click', generateQuiz);

  // Polls
  document.getElementById('addOptionBtn').addEventListener('click', addPollOption);
  document.getElementById('createPollBtn').addEventListener('click', createPoll);

  // Settings
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  document.getElementById('closeSettingsBtn').addEventListener('click', closeSettings);
  document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);

  // Load settings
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

// Start session
async function startSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  chrome.tabs.sendMessage(tab.id, { action: 'startRecording' }, async (response) => {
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
    }
  });
}

// Stop session
async function stopSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  chrome.tabs.sendMessage(tab.id, { action: 'stopRecording' }, async (response) => {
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
  });
}

// Refresh session data
async function refreshSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  chrome.tabs.sendMessage(tab.id, { action: 'getCurrentSessionData' }, async (response) => {
    if (response && response.data) {
      currentSession = response.data;
      await saveSession();
      updateSessionUI();
    }
  });
}

// Check active session
async function checkActiveSession() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  try {
    chrome.tabs.sendMessage(tab.id, { action: 'getCurrentSessionData' }, (response) => {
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
    // Content script not available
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

// Generate summary
async function generateSummary() {
  const cfg = await loadConfig();
  
  if (!currentSession) {
    const noSessionMsg = cfg.ui.messages.noSession || 'Please start a session first';
    alert(noSessionMsg);
    return;
  }

  const summaryContent = document.getElementById('summaryContent');
  const generatingMsg = cfg.ui.messages.generatingSummary || 'Generating summary...';
  summaryContent.innerHTML = `<div class="loading"><div class="spinner"></div><p>${generatingMsg}</p></div>`;

  try {
    chrome.runtime.sendMessage({
      action: 'generateSummary',
      sessionData: currentSession
    }, (response) => {
      if (response && response.summary) {
        currentSession.summary = response.summary;
        displaySummary(response.summary);
        saveSession();
      } else {
        const placeholder = cfg.ui.placeholders.summary || 'Failed to generate summary. Please try again.';
        summaryContent.innerHTML = `<p class="placeholder">${placeholder}</p>`;
      }
    });
  } catch (error) {
    summaryContent.innerHTML = '<p class="placeholder">Error generating summary: ' + error.message + '</p>';
  }
}

// Display summary
function displaySummary(summary) {
  const summaryContent = document.getElementById('summaryContent');
  summaryContent.innerHTML = `<div class="summary-text">${summary.replace(/\n/g, '<br>')}</div>`;
}

// Generate quiz
async function generateQuiz() {
  const cfg = await loadConfig();
  
  if (!currentSession) {
    const noSessionMsg = cfg.ui.messages.noSession || 'Please start a session first';
    alert(noSessionMsg);
    return;
  }

  const questionCount = parseInt(document.getElementById('questionCount').value) || cfg.extension.defaultQuestionCount || 5;
  const quizContent = document.getElementById('quizContent');
  const generatingMsg = cfg.ui.messages.generatingQuiz || 'Generating quiz...';
  quizContent.innerHTML = `<div class="loading"><div class="spinner"></div><p>${generatingMsg}</p></div>`;

  try {
    chrome.runtime.sendMessage({
      action: 'generateQuiz',
      sessionData: currentSession,
      count: questionCount
    }, (response) => {
      if (response && response.quiz) {
        currentQuiz = response.quiz;
        currentSession.quiz = response.quiz;
        displayQuiz(response.quiz);
        saveSession();
      } else {
        const placeholder = cfg.ui.placeholders.quiz || 'Failed to generate quiz. Please try again.';
        quizContent.innerHTML = `<p class="placeholder">${placeholder}</p>`;
      }
    });
  } catch (error) {
    quizContent.innerHTML = '<p class="placeholder">Error generating quiz: ' + error.message + '</p>';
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

// Create poll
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
  document.getElementById('settingsModal').classList.remove('hidden');
}

function closeSettings() {
  document.getElementById('settingsModal').classList.add('hidden');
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
  const cfg = await loadConfig();
  const storageKeys = cfg.storage.keys;
  const result = await chrome.storage.local.get([storageKeys.apiKey, storageKeys.apiProvider]);
  
  if (result[storageKeys.apiKey]) {
    document.getElementById('apiKey').value = result[storageKeys.apiKey];
  }
  if (result[storageKeys.apiProvider]) {
    document.getElementById('apiProvider').value = result[storageKeys.apiProvider];
  } else {
    document.getElementById('apiProvider').value = cfg.api.defaultProvider || 'gemini';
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

