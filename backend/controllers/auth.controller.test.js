const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const { setupTestDB, clearTestDB, teardownTestDB } = require('../tests/testSetup');

describe('Auth Controller & Routes', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  describe('POST /api/auth/register', () => {
    test('registers a new user and returns 201 with JWT token and sanitized user', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Alice Student',
        email: 'alice@example.com',
        password: 'password123',
        studyGoal: 'Ace Algorithms',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.email).toBe('alice@example.com');
      expect(res.body.user.name).toBe('Alice Student');
      expect(res.body.user.password).toBeUndefined();
    });

    test('returns 400 when required fields are missing or invalid', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'A',
        email: 'invalid-email',
        password: '123',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(Array.isArray(res.body.errors)).toBe(true);
    });

    test('returns 409 when registering with an existing email', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice Student',
        email: 'alice@example.com',
        password: 'password123',
      });

      const res = await request(app).post('/api/auth/register').send({
        name: 'Alice Duplicate',
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    test('returns 500 when database fails during registration', async () => {
      const spy = jest.spyOn(User, 'findOne').mockRejectedValueOnce(new Error('DB failure'));

      const res = await request(app).post('/api/auth/register').send({
        name: 'Bob Student',
        email: 'bob@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);
      spy.mockRestore();
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice Student',
        email: 'alice@example.com',
        password: 'password123',
      });
    });

    test('logs in with valid credentials and returns 200 with token', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.email).toBe('alice@example.com');
      expect(res.body.user.password).toBeUndefined();
    });

    test('returns 401 for wrong password', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'wrongpassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test('returns 400 when email or password is missing', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET & PUT /api/auth/profile', () => {
    let token;

    beforeEach(async () => {
      const regRes = await request(app).post('/api/auth/register').send({
        name: 'Alice Student',
        email: 'alice@example.com',
        password: 'password123',
      });
      token = regRes.body.token;
    });

    test('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/auth/profile');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test('returns 401 when JWT token is invalid', async () => {
      const res = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    test('returns user profile when authenticated', async () => {
      const res = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.email).toBe('alice@example.com');
      expect(res.body.user.password).toBeUndefined();
    });

    test('updates user profile name and studyGoal', async () => {
      const res = await request(app)
        .put('/api/auth/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Alice Updated', studyGoal: 'Master Machine Learning' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.user.name).toBe('Alice Updated');
      expect(res.body.user.studyGoal).toBe('Master Machine Learning');
    });
  });
});

