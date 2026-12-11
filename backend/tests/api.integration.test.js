const request = require('supertest');
const app = require('../app');
const geminiService = require('../services/ai/gemini.service');
const redisService = require('../services/cache/redis.service');
const {
  setupTestDB,
  clearTestDB,
  teardownTestDB,
  createMockRedis,
} = require('./testSetup');

describe('AI Study Assistant End-to-End Integration', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    redisService.setClient(createMockRedis(), true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await redisService.disconnect();
    await teardownTestDB();
  });

  test('GET /api/health returns 200 with dependency status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.dependencies).toHaveProperty('mongodb');
    expect(res.body.dependencies).toHaveProperty('redis');
  });

  test('returns 404 JSON for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('complete student workflow: register -> note -> upload -> RAG chat -> quiz -> submit -> analytics', async () => {
    jest.spyOn(geminiService, 'generateEmbedding').mockResolvedValue([0.9, 0.1, 0.0]);
    jest
      .spyOn(geminiService, 'generateRagAnswer')
      .mockResolvedValue('HTTP is stateless and runs over TCP [Source: networking.txt, Chunk #0].');
    jest.spyOn(geminiService, 'generateQuizQuestions').mockResolvedValue([
      {
        question: 'Which property describes HTTP?',
        options: ['Stateful', 'Stateless', 'Peer-only', 'Hardware-only'],
        correctAnswerIndex: 1,
        explanation: 'HTTP is a stateless application-layer protocol.',
      },
    ]);

    // 1. Register
    const reg = await request(app).post('/api/auth/register').send({
      name: 'End To End User',
      email: 'e2e@example.com',
      password: 'password123',
    });
    expect(reg.status).toBe(201);
    const { token } = reg.body;

    // 2. Create Note
    const noteRes = await request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Computer Networks',
        subject: 'Networking',
        content: 'TCP provides reliable ordered delivery.',
        tags: ['tcp', 'http'],
      });
    expect(noteRes.status).toBe(201);

    // 3. Upload Document
    const docRes = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('subject', 'Networking')
      .attach('file', Buffer.from('HTTP is a stateless protocol built on top of TCP.'), {
        filename: 'networking.txt',
        contentType: 'text/plain',
      });
    expect(docRes.status).toBe(201);
    const docId = docRes.body.document._id;

    // 4. Ask AI Study Chat
    const chatRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({
        question: 'Is HTTP stateful or stateless?',
        documentId: docId,
      });
    expect(chatRes.status).toBe(200);
    expect(chatRes.body.grounded).toBe(true);
    expect(chatRes.body.sources).toHaveLength(1);

    // 5. Generate Quiz
    const quizRes = await request(app)
      .post('/api/quiz/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        documentId: docId,
        subject: 'Networking',
        difficulty: 'Easy',
        numQuestions: 1,
      });
    expect(quizRes.status).toBe(201);
    expect(quizRes.body.quiz.questions[0].correctAnswerIndex).toBeUndefined();

    // 6. Submit Quiz
    const submitRes = await request(app)
      .post(`/api/quiz/${quizRes.body.quiz._id}/submit`)
      .set('Authorization', `Bearer ${token}`)
      .send({ answers: [1] });
    expect(submitRes.status).toBe(201);
    expect(submitRes.body.attempt.percentage).toBe(100);

    // 7. Check Dashboard & Performance Analytics
    const dashRes = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.stats.totalNotes).toBe(1);
    expect(dashRes.body.stats.totalDocuments).toBe(1);
    expect(dashRes.body.stats.totalQuizzesCompleted).toBe(1);
    expect(dashRes.body.stats.averageQuizScore).toBe(100);
  });
});

