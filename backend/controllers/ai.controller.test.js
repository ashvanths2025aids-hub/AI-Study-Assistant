const request = require('supertest');
const app = require('../app');
const Document = require('../models/Document');
const DocumentChunk = require('../models/DocumentChunk');
const ChatHistory = require('../models/ChatHistory');
const geminiService = require('../services/ai/gemini.service');
const redisService = require('../services/cache/redis.service');
const {
  setupTestDB,
  clearTestDB,
  teardownTestDB,
  createMockRedis,
} = require('../tests/testSetup');

describe('AI RAG Chat Controller & Routes', () => {
  let tokenA;
  let userAId;
  let tokenB;
  let docA;

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    redisService.setClient(createMockRedis(), true);

    const userA = await request(app).post('/api/auth/register').send({
      name: 'RAG Student A',
      email: 'raga@example.com',
      password: 'password123',
    });
    tokenA = userA.body.token;
    userAId = userA.body.user._id;

    const userB = await request(app).post('/api/auth/register').send({
      name: 'RAG Student B',
      email: 'ragb@example.com',
      password: 'password123',
    });
    tokenB = userB.body.token;

    docA = await Document.create({
      userId: userAId,
      fileName: 'mitochondria-lecture.pdf',
      fileType: 'pdf',
      subject: 'Biology',
      extractedText: 'Mitochondria generate most of the cell supply of ATP.',
      processingStatus: 'completed',
      chunkCount: 1,
    });

    await DocumentChunk.create({
      documentId: docA._id,
      userId: userAId,
      chunkText: 'Mitochondria generate most of the cell supply of ATP through oxidative phosphorylation.',
      embedding: [1, 0, 0],
      chunkIndex: 0,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await redisService.disconnect();
    await teardownTestDB();
  });

  describe('POST /api/ai/chat', () => {
    test('retrieves relevant chunks and answers grounded in document with sources', async () => {
      jest.spyOn(geminiService, 'generateEmbedding').mockResolvedValue([0.98, 0.1, 0]);
      const ragSpy = jest
        .spyOn(geminiService, 'generateRagAnswer')
        .mockResolvedValue('Mitochondria generate ATP via oxidative phosphorylation [Source: mitochondria-lecture.pdf, Chunk #0].');

      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          question: 'How do mitochondria generate ATP?',
          documentId: String(docA._id),
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.grounded).toBe(true);
      expect(res.body.answer).toContain('ATP');
      expect(res.body.sources).toHaveLength(1);
      expect(res.body.sources[0].fileName).toBe('mitochondria-lecture.pdf');
      expect(res.body.chatId).toBeTruthy();
      expect(ragSpy).toHaveBeenCalledTimes(1);
    });

    test('informs user without calling Gemini when no relevant chunks exist', async () => {
      jest.spyOn(geminiService, 'generateEmbedding').mockResolvedValue([0, 1, 0]); // Orthogonal vector => cosine 0
      const ragSpy = jest.spyOn(geminiService, 'generateRagAnswer');

      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          question: 'What is the capital of Mars?',
          documentId: String(docA._id),
        });

      expect(res.status).toBe(200);
      expect(res.body.grounded).toBe(false);
      expect(res.body.sources).toEqual([]);
      expect(res.body.answer).toContain('could not find relevant information');
      expect(ragSpy).not.toHaveBeenCalled();
    });

    test('maintains conversation history when chatId is passed', async () => {
      jest.spyOn(geminiService, 'generateEmbedding').mockResolvedValue([1, 0, 0]);
      jest.spyOn(geminiService, 'generateRagAnswer').mockResolvedValue('Follow-up grounded answer.');

      const first = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ question: 'First question about ATP?' });

      const second = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          question: 'Tell me more about oxidative phosphorylation.',
          chatId: first.body.chatId,
        });

      expect(second.status).toBe(200);
      expect(second.body.chatId).toBe(first.body.chatId);
      expect(second.body.chat.messages).toHaveLength(4);
    });

    test('returns 404 when accessing another user document', async () => {
      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({
          question: 'Explain ATP',
          documentId: String(docA._id),
        });

      expect(res.status).toBe(404);
    });

    test('returns 400 when question is empty', async () => {
      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ question: '   ' });

      expect(res.status).toBe(400);
    });
  });

  describe('GET & DELETE /api/ai/chat/history', () => {
    test('lists and deletes user chat history with ownership enforcement', async () => {
      const chat = await ChatHistory.create({
        userId: userAId,
        documentId: docA._id,
        title: 'Mitochondria Chat',
        messages: [{ role: 'user', content: 'Hi', sources: [] }],
      });

      const listRes = await request(app)
        .get('/api/ai/chat/history')
        .set('Authorization', `Bearer ${tokenA}`);

      expect(listRes.status).toBe(200);
      expect(listRes.body.conversations).toHaveLength(1);

      const otherDelete = await request(app)
        .delete(`/api/ai/chat/history/${chat._id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(otherDelete.status).toBe(404);

      const ownDelete = await request(app)
        .delete(`/api/ai/chat/history/${chat._id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(ownDelete.status).toBe(200);
    });
  });
});

