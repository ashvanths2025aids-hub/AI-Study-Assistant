const request = require('supertest');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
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

jest.mock('pdf-parse', () => jest.fn());
jest.mock('mammoth', () => ({
  extractRawText: jest.fn(),
}));

describe('Documents Controller & Routes', () => {
  let tokenA;
  let tokenB;

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    redisService.setClient(createMockRedis(), true);
    jest.spyOn(geminiService, 'generateEmbedding').mockResolvedValue([0.8, 0.2, 0.1]);

    const userA = await request(app).post('/api/auth/register').send({
      name: 'Doc Student A',
      email: 'doca@example.com',
      password: 'password123',
    });
    tokenA = userA.body.token;

    const userB = await request(app).post('/api/auth/register').send({
      name: 'Doc Student B',
      email: 'docb@example.com',
      password: 'password123',
    });
    tokenB = userB.body.token;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await redisService.disconnect();
    await teardownTestDB();
  });

  describe('POST /api/documents/upload', () => {
    test('uploads a TXT file, extracts text, chunks, embeds, and stores in MongoDB', async () => {
      const content =
        'Photosynthesis is the process by which green plants convert sunlight into chemical energy. ' +
        'Chlorophyll absorbs light primarily in the blue and red wavelengths.';

      const res = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${tokenA}`)
        .field('subject', 'Biology')
        .attach('file', Buffer.from(content, 'utf8'), {
          filename: 'biology-notes.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.document.fileName).toBe('biology-notes.txt');
      expect(res.body.document.fileType).toBe('txt');
      expect(res.body.document.processingStatus).toBe('completed');
      expect(res.body.document.chunkCount).toBeGreaterThanOrEqual(1);

      const chunks = await DocumentChunk.find({ documentId: res.body.document._id });
      expect(chunks.length).toBeGreaterThanOrEqual(1);
      expect(chunks[0].embedding).toEqual([0.8, 0.2, 0.1]);
    });

    test('uploads a PDF file and extracts text using pdf-parse', async () => {
      pdfParse.mockResolvedValueOnce({ text: 'Operating systems manage CPU scheduling and virtual memory.' });

      const res = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${tokenA}`)
        .field('subject', 'Operating Systems')
        .attach('file', Buffer.from('%PDF-1.4 fake pdf'), {
          filename: 'os-slides.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(201);
      expect(res.body.document.fileType).toBe('pdf');
      expect(res.body.document.processingStatus).toBe('completed');
    });

    test('uploads a DOCX file and extracts text using mammoth', async () => {
      mammoth.extractRawText.mockResolvedValueOnce({
        value: 'Linear algebra studies vector spaces and linear transformations.',
      });

      const res = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${tokenA}`)
        .attach('file', Buffer.from('PK fake docx'), {
          filename: 'linear-algebra.docx',
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

      expect(res.status).toBe(201);
      expect(res.body.document.fileType).toBe('docx');
    });

    test('rejects unsupported file types with 400', async () => {
      const res = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${tokenA}`)
        .attach('file', Buffer.from('console.log(1);'), {
          filename: 'script.js',
          contentType: 'application/javascript',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('returns 400 when no file is attached', async () => {
      const res = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${tokenA}`)
        .field('subject', 'History');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('marks document as failed when embedding generation throws', async () => {
      geminiService.generateEmbedding.mockRejectedValueOnce(new Error('Gemini quota exceeded'));

      const res = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${tokenA}`)
        .attach('file', Buffer.from('Some readable study text here.'), {
          filename: 'fail.txt',
          contentType: 'text/plain',
        });

      expect(res.status).toBe(500);
      const savedDoc = await Document.findOne({ fileName: 'fail.txt' });
      expect(savedDoc.processingStatus).toBe('failed');
    });
  });

  describe('GET & DELETE /api/documents', () => {
    let docId;

    beforeEach(async () => {
      const uploadRes = await request(app)
        .post('/api/documents/upload')
        .set('Authorization', `Bearer ${tokenA}`)
        .attach('file', Buffer.from('Study content for retrieval and caching.'), {
          filename: 'study.txt',
          contentType: 'text/plain',
        });
      docId = uploadRes.body.document._id;
    });

    test('lists user documents and caches result in Redis', async () => {
      const first = await request(app)
        .get('/api/documents')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(first.status).toBe(200);
      expect(first.body.documents).toHaveLength(1);
      expect(first.body.cached).toBe(false);

      const second = await request(app)
        .get('/api/documents')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(second.status).toBe(200);
      expect(second.body.cached).toBe(true);
    });

    test('enforces ownership on GET and DELETE /api/documents/:id', async () => {
      const otherGet = await request(app)
        .get(`/api/documents/${docId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(otherGet.status).toBe(404);

      const otherDel = await request(app)
        .delete(`/api/documents/${docId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(otherDel.status).toBe(404);
    });

    test('deletes document and associated chunks', async () => {
      const delRes = await request(app)
        .delete(`/api/documents/${docId}`)
        .set('Authorization', `Bearer ${tokenA}`);

      expect(delRes.status).toBe(200);
      expect(delRes.body.success).toBe(true);

      const remainingChunks = await DocumentChunk.find({ documentId: docId });
      expect(remainingChunks).toHaveLength(0);
    });
  });
});

