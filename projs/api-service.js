// API Service for AI-powered summarization and quiz generation
// This file provides a unified interface for different AI providers

class AIService {
  constructor(apiKey, provider = 'openai') {
    this.apiKey = apiKey;
    this.provider = provider;
    this.baseURL = this.getBaseURL(provider);
  }

  getBaseURL(provider) {
    const urls = {
      openai: 'https://api.openai.com/v1',
      anthropic: 'https://api.anthropic.com/v1',
      cohere: 'https://api.cohere.ai/v1',
      google: 'https://generativelanguage.googleapis.com/v1'
    };
    return urls[provider] || urls.openai;
  }

  async generateSummary(content, maxLength = 500) {
    if (!this.apiKey) {
      throw new Error('API key not configured');
    }

    const prompt = `Please provide a concise summary of the following content in approximately ${maxLength} words. Focus on the key points and main ideas:\n\n${content.substring(0, 10000)}`;

    try {
      if (this.provider === 'openai') {
        return await this.callOpenAI(prompt, 'summary');
      } else if (this.provider === 'anthropic') {
        return await this.callAnthropic(prompt, 'summary');
      } else {
        return await this.callOpenAI(prompt, 'summary');
      }
    } catch (error) {
      console.error('Error generating summary:', error);
      throw error;
    }
  }

  async generateQuiz(content, questionCount = 5) {
    if (!this.apiKey) {
      throw new Error('API key not configured');
    }

    const prompt = `Based on the following content, generate ${questionCount} multiple-choice quiz questions. For each question, provide:
1. A clear question
2. Four answer options (A, B, C, D)
3. The correct answer (A, B, C, or D)
4. A brief explanation

Format the response as JSON:
{
  "questions": [
    {
      "id": "q1",
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Explanation text"
    }
  ]
}

Content:\n${content.substring(0, 10000)}`;

    try {
      if (this.provider === 'openai') {
        return await this.callOpenAI(prompt, 'quiz', true);
      } else if (this.provider === 'anthropic') {
        return await this.callAnthropic(prompt, 'quiz', true);
      } else {
        return await this.callOpenAI(prompt, 'quiz', true);
      }
    } catch (error) {
      console.error('Error generating quiz:', error);
      throw error;
    }
  }

  async callOpenAI(prompt, type, jsonMode = false) {
    const response = await fetch(`${this.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: type === 'summary'
              ? 'You are a helpful assistant that creates concise, informative summaries of educational content.'
              : 'You are a helpful assistant that creates educational quiz questions based on content. Always respond with valid JSON.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: type === 'summary' ? 500 : 2000,
        ...(jsonMode && { response_format: { type: 'json_object' } })
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || 'API request failed');
    }

    const data = await response.json();
    const content = data.choices[0].message.content;

    if (jsonMode) {
      try {
        return JSON.parse(content);
      } catch (e) {
        // Try to extract JSON from markdown code blocks
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          return JSON.parse(jsonMatch[1]);
        }
        throw new Error('Failed to parse JSON response');
      }
    }

    return content;
  }

  async callAnthropic(prompt, type, jsonMode = false) {
    const response = await fetch(`${this.baseURL}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-3-opus-20240229',
        max_tokens: type === 'summary' ? 500 : 2000,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ],
        system: type === 'summary'
          ? 'You are a helpful assistant that creates concise, informative summaries of educational content.'
          : 'You are a helpful assistant that creates educational quiz questions based on content. Always respond with valid JSON.'
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error?.message || 'API request failed');
    }

    const data = await response.json();
    const content = data.content[0].text;

    if (jsonMode) {
      try {
        return JSON.parse(content);
      } catch (e) {
        const jsonMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (jsonMatch) {
          return JSON.parse(jsonMatch[1]);
        }
        throw new Error('Failed to parse JSON response');
      }
    }

    return content;
  }
}

// Export for use in background script
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AIService;
}

