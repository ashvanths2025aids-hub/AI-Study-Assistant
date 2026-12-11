const { GoogleGenAI } = require('@google/genai');
const env = require('../../config/env');

let cachedClient = null;
let cachedApiKey = null;

function getGeminiClient() {
  if (!env.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  if (!cachedClient || cachedApiKey !== env.geminiApiKey) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
    cachedApiKey = env.geminiApiKey;
  }
  return cachedClient;
}

function resetGeminiClient() {
  cachedClient = null;
  cachedApiKey = null;
}

function extractResponseText(response) {
  if (!response) return '';
  if (typeof response.text === 'function') {
    return response.text();
  }
  if (typeof response.text === 'string') {
    return response.text;
  }
  const candidateText = response.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('');
  return candidateText || '';
}

async function generateEmbedding(text) {
  const input = String(text || '').trim();
  if (!input) {
    throw new Error('Cannot generate embedding for empty text');
  }

  const ai = getGeminiClient();
  const response = await ai.models.embedContent({
    model: env.geminiEmbedModel,
    contents: input,
  });

  const values =
    response?.embeddings?.[0]?.values ||
    response?.embedding?.values ||
    null;

  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Gemini embedding response did not contain vector values');
  }

  return values;
}

async function generateRagAnswer({ question, contextChunks, conversationHistory = [] }) {
  const ai = getGeminiClient();

  const contextBlock = contextChunks
    .map(
      (chunk, idx) =>
        `[Excerpt ${idx + 1} | Source: ${chunk.fileName || 'Document'} | Chunk #${chunk.chunkIndex}]\n${chunk.chunkText}`
    )
    .join('\n\n---\n\n');

  const historyBlock = conversationHistory
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const systemInstruction = [
    'You are AI Study Assistant, a strict retrieval-augmented tutor.',
    'Answer the student question using ONLY the provided study material excerpts below.',
    'Do NOT use outside knowledge, do NOT extrapolate beyond the excerpts, and do NOT fabricate facts.',
    'Cite the source document file name and chunk number when making claims (e.g., [Source: notes.pdf, Chunk #2]).',
    'If the provided excerpts do not contain enough information to answer the question, explicitly say: "I could not find the answer to that question in your uploaded study materials." and briefly mention what is missing.',
  ].join(' ');

  const prompt = [
    historyBlock ? `Recent Conversation:\n${historyBlock}\n` : '',
    `Study Material Excerpts:\n${contextBlock}\n`,
    `Student Question: ${question}`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: env.geminiChatModel,
    contents: prompt,
    config: {
      systemInstruction,
      temperature: 0.2,
    },
  });

  const answer = extractResponseText(response).trim();
  if (!answer) {
    throw new Error('Gemini did not return a valid answer');
  }
  return answer;
}

function parseJsonPayload(rawText) {
  const trimmed = String(rawText || '').trim();
  const stripped = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(stripped);
}

async function generateQuizQuestions({ contextText, subject, difficulty, numQuestions }) {
  const ai = getGeminiClient();

  const systemInstruction = [
    'You are an expert academic quiz creator.',
    'Create accurate multiple-choice questions strictly grounded in the provided study material.',
    'Return ONLY valid JSON with no extra commentary or markdown.',
  ].join(' ');

  const prompt = `Generate exactly ${numQuestions} multiple-choice questions on the subject "${subject}" at "${difficulty}" difficulty based strictly on the study material below.

Requirements:
- Return a JSON object with a "questions" array of length ${numQuestions}.
- Each item must have:
  - "question": clear question string
  - "options": array of exactly 4 distinct answer choices (strings)
  - "correctAnswerIndex": integer 0, 1, 2, or 3 indicating the correct option
  - "explanation": concise explanation referencing why the correct answer is right based on the material

Study Material:
${contextText}`;

  const response = await ai.models.generateContent({
    model: env.geminiChatModel,
    contents: prompt,
    config: {
      systemInstruction,
      temperature: 0.3,
      responseMimeType: 'application/json',
    },
  });

  const rawText = extractResponseText(response);
  const parsed = parseJsonPayload(rawText);
  const rawQuestions = Array.isArray(parsed) ? parsed : parsed?.questions;

  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new Error('Gemini returned an invalid quiz format');
  }

  const normalized = rawQuestions.slice(0, numQuestions).map((q, idx) => {
    const options = Array.isArray(q.options) ? q.options.map((o) => String(o).trim()) : [];
    const correctAnswerIndex = Number(q.correctAnswerIndex);
    if (
      !q.question ||
      options.length !== 4 ||
      !Number.isInteger(correctAnswerIndex) ||
      correctAnswerIndex < 0 ||
      correctAnswerIndex > 3
    ) {
      throw new Error(`Invalid question structure at index ${idx}`);
    }
    return {
      question: String(q.question).trim(),
      options,
      correctAnswerIndex,
      explanation: String(q.explanation || '').trim(),
    };
  });

  return normalized;
}

module.exports = {
  getGeminiClient,
  resetGeminiClient,
  extractResponseText,
  generateEmbedding,
  generateRagAnswer,
  generateQuizQuestions,
  parseJsonPayload,
};

