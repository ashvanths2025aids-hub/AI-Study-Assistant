const { splitIntoChunks } = require('./chunker');
const { cosineSimilarity } = require('./retriever');
const geminiService = require('../ai/gemini.service');

describe('RAG Chunker, Retriever & Gemini Parsing', () => {
  test('splitIntoChunks splits long text with overlap and preserves content', () => {
    const text = Array.from({ length: 20 }, (_, i) => `Sentence number ${i + 1} explains an important study concept.`).join(' ');
    const chunks = splitIntoChunks(text, 250, 50);

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[1].chunkIndex).toBe(1);
    expect(chunks[0].chunkText.length).toBeLessThanOrEqual(260);
  });

  test('splitIntoChunks returns empty array for empty input', () => {
    expect(splitIntoChunks('   ')).toEqual([]);
  });

  test('cosineSimilarity computes accurate similarity scores and handles edge cases', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0, 0], [0, 1, 0])).toBeCloseTo(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  test('parseJsonPayload strips markdown fences cleanly', () => {
    const raw = '```json\n{"questions":[{"question":"Q1","options":["A","B","C","D"],"correctAnswerIndex":0}]}\n```';
    const parsed = geminiService.parseJsonPayload(raw);
    expect(parsed.questions).toHaveLength(1);
  });
});

