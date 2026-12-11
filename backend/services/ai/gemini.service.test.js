const { GoogleGenAI } = require('@google/genai');
const env = require('../../config/env');
const geminiService = require('./gemini.service');

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn(),
}));

describe('GeminiService', () => {
  const originalKey = env.geminiApiKey;

  beforeEach(() => {
    env.geminiApiKey = 'test-gemini-key';
    geminiService.resetGeminiClient();
    jest.clearAllMocks();
  });

  afterAll(() => {
    env.geminiApiKey = originalKey;
    geminiService.resetGeminiClient();
  });

  test('throws error when GEMINI_API_KEY is missing', async () => {
    env.geminiApiKey = '';
    geminiService.resetGeminiClient();
    await expect(geminiService.generateEmbedding('hello')).rejects.toThrow(
      'GEMINI_API_KEY is not configured'
    );
  });

  test('generateEmbedding extracts vector values from GoogleGenAI response', async () => {
    GoogleGenAI.mockImplementation(() => ({
      models: {
        embedContent: jest.fn().mockResolvedValue({
          embeddings: [{ values: [0.1, 0.2, 0.3] }],
        }),
      },
    }));

    const vec = await geminiService.generateEmbedding('Sample text');
    expect(vec).toEqual([0.1, 0.2, 0.3]);
  });

  test('generateRagAnswer builds grounded prompt and returns text', async () => {
    const generateContent = jest.fn().mockResolvedValue({
      text: 'Grounded explanation [Source: notes.pdf, Chunk #0].',
    });
    GoogleGenAI.mockImplementation(() => ({
      models: { generateContent },
    }));

    const answer = await geminiService.generateRagAnswer({
      question: 'What is RAG?',
      contextChunks: [{ fileName: 'notes.pdf', chunkIndex: 0, chunkText: 'RAG retrieves context.' }],
      conversationHistory: [{ role: 'user', content: 'Hi' }],
    });

    expect(answer).toContain('Grounded explanation');
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  test('generateQuizQuestions parses and validates structured JSON quiz', async () => {
    GoogleGenAI.mockImplementation(() => ({
      models: {
        generateContent: jest.fn().mockResolvedValue({
          text: JSON.stringify({
            questions: [
              {
                question: 'What is 2 + 2?',
                options: ['3', '4', '5', '6'],
                correctAnswerIndex: 1,
                explanation: '2 + 2 equals 4.',
              },
            ],
          }),
        }),
      },
    }));

    const questions = await geminiService.generateQuizQuestions({
      contextText: 'Basic arithmetic facts.',
      subject: 'Math',
      difficulty: 'Easy',
      numQuestions: 1,
    });

    expect(questions).toHaveLength(1);
    expect(questions[0].correctAnswerIndex).toBe(1);
  });

  test('generateQuizQuestions rejects invalid question format', async () => {
    GoogleGenAI.mockImplementation(() => ({
      models: {
        generateContent: jest.fn().mockResolvedValue({
          text: JSON.stringify({
            questions: [{ question: 'Broken', options: ['Only one'], correctAnswerIndex: 0 }],
          }),
        }),
      },
    }));

    await expect(
      geminiService.generateQuizQuestions({
        contextText: 'Text',
        subject: 'Math',
        difficulty: 'Easy',
        numQuestions: 1,
      })
    ).rejects.toThrow('Invalid question structure');
  });
});

