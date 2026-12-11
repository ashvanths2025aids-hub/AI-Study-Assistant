const request = require('supertest');
const app = require('../app');
const Document = require('../models/Document');
const DocumentChunk = require('../models/DocumentChunk');
const geminiService = require('../services/ai/gemini.service');
const redisService = require('../services/cache/redis.service');
const {
  setupTestDB,
  clearTestDB,
  teardownTestDB,
  createMockRedis,
} = require('../tests/testSetup');

const SAMPLE_QUESTIONS = [
  {
    question: 'What molecule is the primary energy currency of the cell?',
    options: ['DNA', 'ATP', 'RNA', 'Glucose'],
    correctAnswerIndex: 1,
    explanation: 'ATP (adenosine triphosphate) stores and transfers chemical energy in cells.',
  },
  {
    question: 'Where does oxidative phosphorylation occur?',
    options: ['Nucleus', 'Golgi apparatus', 'Mitochondria', 'Ribosome'],
    correctAnswerIndex: 2,
    explanation: 'Mitochondria are the site of oxidative phosphorylation.',
  },
];

describe('Quiz Controller & Routes', () => {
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
      name: 'Quiz Student A',
      email: 'quiza@example.com',
      password: 'password123',
    });
    tokenA = userA.body.token;
    userAId = userA.body.user._id;

    const userB = await request(app).post('/api/auth/register').send({
      name: 'Quiz Student B',
      email: 'quizb@example.com',
      password: 'password123',
    });
    tokenB = userB.body.token;

    docA = await Document.create({
      userId: userAId,
      fileName: 'cell-biology.txt',
      fileType: 'txt',
      subject: 'Biology',
      extractedText: 'ATP is generated in mitochondria via oxidative phosphorylation.',
      processingStatus: 'completed',
      chunkCount: 1,
    });

    await DocumentChunk.create({
      documentId: docA._id,
      userId: userAId,
      chunkText: 'ATP is generated in mitochondria via oxidative phosphorylation.',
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

  describe('POST /api/quiz/generate', () => {
    test('generates a quiz without exposing correct answers before submission and caches template', async () => {
      const genSpy = jest
        .spyOn(geminiService, 'generateQuizQuestions')
        .mockResolvedValue(SAMPLE_QUESTIONS);

      const first = await request(app)
        .post('/api/quiz/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          documentId: String(docA._id),
          subject: 'Biology',
          difficulty: 'Medium',
          numQuestions: 2,
        });

      expect(first.status).toBe(201);
      expect(first.body.success).toBe(true);
      expect(first.body.cached).toBe(false);
      expect(first.body.quiz.questions).toHaveLength(2);
      // Security assertion: answers and explanations must NOT be leaked before submission
      first.body.quiz.questions.forEach((q) => {
        expect(q.correctAnswerIndex).toBeUndefined();
        expect(q.explanation).toBeUndefined();
      });

      const second = await request(app)
        .post('/api/quiz/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          documentId: String(docA._id),
          subject: 'Biology',
          difficulty: 'Medium',
          numQuestions: 2,
        });

      expect(second.status).toBe(201);
      expect(second.body.cached).toBe(true);
      expect(genSpy).toHaveBeenCalledTimes(1);
    });

    test('returns 400 for invalid difficulty or question count', async () => {
      const res = await request(app)
        .post('/api/quiz/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          documentId: String(docA._id),
          difficulty: 'Extreme',
          numQuestions: 50,
        });

      expect(res.status).toBe(400);
    });

    test('returns 404 when generating quiz for another user document', async () => {
      const res = await request(app)
        .post('/api/quiz/generate')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({
          documentId: String(docA._id),
          subject: 'Biology',
          difficulty: 'Easy',
          numQuestions: 2,
        });

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/quiz, GET /api/quiz/:id & POST /api/quiz/:id/submit', () => {
    let quizId;

    beforeEach(async () => {
      jest.spyOn(geminiService, 'generateQuizQuestions').mockResolvedValue(SAMPLE_QUESTIONS);
      const genRes = await request(app)
        .post('/api/quiz/generate')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          documentId: String(docA._id),
          subject: 'Biology',
          difficulty: 'Easy',
          numQuestions: 2,
        });
      quizId = genRes.body.quiz._id;
    });

    test('lists and retrieves quiz without exposing answers', async () => {
      const listRes = await request(app)
        .get('/api/quiz')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.quizzes).toHaveLength(1);
      expect(listRes.body.quizzes[0].questions[0].correctAnswerIndex).toBeUndefined();

      const getRes = await request(app)
        .get(`/api/quiz/${quizId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.quiz.questions[0].correctAnswerIndex).toBeUndefined();
      expect(getRes.body.quiz.questions[0].explanation).toBeUndefined();
    });

    test('submits quiz answers, computes score, stores attempt, and reveals review with explanations', async () => {
      const submitRes = await request(app)
        .post(`/api/quiz/${quizId}/submit`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          answers: [1, 0], // Q0 correct (1), Q1 incorrect (0 instead of 2)
        });

      expect(submitRes.status).toBe(201);
      expect(submitRes.body.success).toBe(true);
      expect(submitRes.body.attempt.score).toBe(1);
      expect(submitRes.body.attempt.totalQuestions).toBe(2);
      expect(submitRes.body.attempt.percentage).toBe(50);
      expect(submitRes.body.review).toHaveLength(2);
      expect(submitRes.body.review[0].isCorrect).toBe(true);
      expect(submitRes.body.review[1].isCorrect).toBe(false);
      expect(submitRes.body.review[1].correctAnswerIndex).toBe(2);
      expect(submitRes.body.review[1].explanation).toContain('Mitochondria');

      const attemptRes = await request(app)
        .get(`/api/quiz/attempts/${submitRes.body.attempt._id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(attemptRes.status).toBe(200);
      expect(attemptRes.body.attempt.percentage).toBe(50);
    });

    test('prevents another user from accessing or submitting the quiz', async () => {
      const getOther = await request(app)
        .get(`/api/quiz/${quizId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(getOther.status).toBe(404);

      const submitOther = await request(app)
        .post(`/api/quiz/${quizId}/submit`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ answers: [1, 2] });
      expect(submitOther.status).toBe(404);
    });

    test('returns 400 when answers array is missing or empty', async () => {
      const res = await request(app)
        .post(`/api/quiz/${quizId}/submit`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ answers: [] });
      expect(res.status).toBe(400);
    });
  });
});

