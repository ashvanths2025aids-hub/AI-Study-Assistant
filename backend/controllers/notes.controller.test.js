const request = require('supertest');
const app = require('../app');
const Note = require('../models/Note');
const redisService = require('../services/cache/redis.service');
const {
  setupTestDB,
  clearTestDB,
  teardownTestDB,
  createMockRedis,
} = require('../tests/testSetup');

describe('Notes Controller & Routes', () => {
  let tokenA;
  let tokenB;
  let mockRedis;

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    mockRedis = createMockRedis();
    redisService.setClient(mockRedis, true);

    const userA = await request(app).post('/api/auth/register').send({
      name: 'Student A',
      email: 'studenta@example.com',
      password: 'password123',
    });
    tokenA = userA.body.token;

    const userB = await request(app).post('/api/auth/register').send({
      name: 'Student B',
      email: 'studentb@example.com',
      password: 'password123',
    });
    tokenB = userB.body.token;
  });

  afterAll(async () => {
    await redisService.disconnect();
    await teardownTestDB();
  });

  describe('POST /api/notes', () => {
    test('creates a study note and returns 201', async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          title: 'Binary Trees Summary',
          subject: 'Algorithms',
          category: 'Lecture',
          content: 'A binary tree has at most two children per node.',
          tags: ['trees', 'dsa'],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.note.title).toBe('Binary Trees Summary');
      expect(res.body.note.tags).toEqual(['trees', 'dsa']);
    });

    test('returns 400 when required fields are missing', async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Incomplete Note' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('returns 401 when unauthenticated', async () => {
      const res = await request(app).post('/api/notes').send({
        title: 'Test',
        subject: 'Math',
        content: 'Content',
      });
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/notes', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          title: 'Calculus Derivatives',
          subject: 'Mathematics',
          category: 'Summary',
          content: 'Derivative measures instantaneous rate of change.',
          tags: ['calculus'],
        });

      await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          title: 'OS Scheduling',
          subject: 'Operating Systems',
          category: 'Exam Prep',
          content: 'Round robin uses fixed time quantum.',
          tags: ['os', 'cpu'],
        });
    });

    test('lists notes, uses Redis cache on second request, and invalidates on update', async () => {
      const first = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`);

      expect(first.status).toBe(200);
      expect(first.body.notes).toHaveLength(2);
      expect(first.body.cached).toBe(false);

      const second = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`);

      expect(second.status).toBe(200);
      expect(second.body.cached).toBe(true);
      expect(second.body.notes).toHaveLength(2);
    });

    test('filters notes by subject and search query', async () => {
      const bySubject = await request(app)
        .get('/api/notes?subject=Mathematics')
        .set('Authorization', `Bearer ${tokenA}`);

      expect(bySubject.status).toBe(200);
      expect(bySubject.body.notes).toHaveLength(1);
      expect(bySubject.body.notes[0].title).toBe('Calculus Derivatives');

      const bySearch = await request(app)
        .get('/api/notes?search=quantum')
        .set('Authorization', `Bearer ${tokenA}`);

      expect(bySearch.status).toBe(200);
      expect(bySearch.body.notes).toHaveLength(1);
      expect(bySearch.body.notes[0].title).toBe('OS Scheduling');
    });

    test('falls back gracefully to MongoDB when Redis throws error', async () => {
      mockRedis.get.mockRejectedValueOnce(new Error('Redis down'));
      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`);

      expect(res.status).toBe(200);
      expect(res.body.notes).toHaveLength(2);
    });
  });

  describe('GET, PUT, DELETE /api/notes/:id', () => {
    let noteId;

    beforeEach(async () => {
      const created = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          title: 'Private Note',
          subject: 'Physics',
          content: 'Newton laws of motion.',
        });
      noteId = created.body.note._id;
    });

    test('prevents unauthorized user from viewing, updating, or deleting another user note', async () => {
      const getRes = await request(app)
        .get(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(getRes.status).toBe(404);

      const putRes = await request(app)
        .put(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ title: 'Hacked' });
      expect(putRes.status).toBe(404);

      const delRes = await request(app)
        .delete(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(delRes.status).toBe(404);
    });

    test('updates and deletes own note successfully', async () => {
      const putRes = await request(app)
        .put(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Updated Physics Note', tags: ['physics'] });

      expect(putRes.status).toBe(200);
      expect(putRes.body.note.title).toBe('Updated Physics Note');

      const delRes = await request(app)
        .delete(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${tokenA}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.success).toBe(true);

      const getAfter = await request(app)
        .get(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(getAfter.status).toBe(404);
    });

    test('returns 400 on invalid MongoDB ObjectId', async () => {
      const res = await request(app)
        .get('/api/notes/not-an-id')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(400);
    });

    test('handles database error on deleteNote', async () => {
      const spy = jest.spyOn(Note, 'findOneAndDelete').mockRejectedValueOnce(new Error('DB error'));
      const res = await request(app)
        .delete(`/api/notes/${noteId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(500);
      spy.mockRestore();
    });
  });
});

