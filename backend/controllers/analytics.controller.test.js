const request = require('supertest');
const app = require('../app');
const Note = require('../models/Note');
const Document = require('../models/Document');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const redisService = require('../services/cache/redis.service');
const {
  setupTestDB,
  clearTestDB,
  teardownTestDB,
  createMockRedis,
} = require('../tests/testSetup');

describe('Analytics Controller & Routes', () => {
  let token;
  let userId;

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    redisService.setClient(createMockRedis(), true);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Analytics Student',
      email: 'analytics@example.com',
      password: 'password123',
    });
    token = reg.body.token;
    userId = reg.body.user._id;

    await Note.create({
      userId,
      title: 'Thermodynamics',
      subject: 'Physics',
      content: 'Entropy increases in isolated systems.',
    });

    const doc = await Document.create({
      userId,
      fileName: 'thermo.pdf',
      fileType: 'pdf',
      subject: 'Physics',
      processingStatus: 'completed',
      chunkCount: 2,
    });

    const quiz = await Quiz.create({
      userId,
      documentId: doc._id,
      title: 'Physics Quiz',
      subject: 'Physics',
      difficulty: 'Medium',
      questions: [
        {
          question: 'First law of thermodynamics?',
          options: ['Energy conserved', 'Zero entropy', 'Constant pressure', 'None'],
          correctAnswerIndex: 0,
          explanation: 'Energy is conserved.',
        },
      ],
    });

    await QuizAttempt.create([
      {
        userId,
        quizId: quiz._id,
        answers: [{ questionIndex: 0, selectedOption: 0, correctAnswerIndex: 0, isCorrect: true }],
        score: 1,
        totalQuestions: 1,
        percentage: 100,
      },
      {
        userId,
        quizId: quiz._id,
        answers: [{ questionIndex: 0, selectedOption: 1, correctAnswerIndex: 0, isCorrect: false }],
        score: 0,
        totalQuestions: 1,
        percentage: 0,
      },
    ]);
  });

  afterAll(async () => {
    await redisService.disconnect();
    await teardownTestDB();
  });

  describe('GET /api/analytics/dashboard', () => {
    test('computes dashboard metrics and caches them in Redis', async () => {
      const first = await request(app)
        .get('/api/analytics/dashboard')
        .set('Authorization', `Bearer ${token}`);

      expect(first.status).toBe(200);
      expect(first.body.success).toBe(true);
      expect(first.body.cached).toBe(false);
      expect(first.body.stats.totalNotes).toBe(1);
      expect(first.body.stats.totalDocuments).toBe(1);
      expect(first.body.stats.totalQuizzesCompleted).toBe(2);
      expect(first.body.stats.averageQuizScore).toBe(50);
      expect(first.body.stats.recentActivities.length).toBeGreaterThan(0);

      const second = await request(app)
        .get('/api/analytics/dashboard')
        .set('Authorization', `Bearer ${token}`);

      expect(second.status).toBe(200);
      expect(second.body.cached).toBe(true);
    });

    test('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/analytics/dashboard');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/analytics/performance', () => {
    test('returns quiz history, subject-wise breakdown, and progress timeline', async () => {
      const res = await request(app)
        .get('/api/analytics/performance')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.performance.totalAttempts).toBe(2);
      expect(res.body.performance.averagePercentage).toBe(50);
      expect(res.body.performance.highestScore).toBe(100);
      expect(res.body.performance.lowestScore).toBe(0);
      expect(res.body.performance.subjectPerformance[0].subject).toBe('Physics');
      expect(res.body.performance.quizHistory).toHaveLength(2);
    });
  });
});

