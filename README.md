# AI Study Assistant

AI Study Assistant is a full-stack, AI-powered study platform that helps students organize study notes, upload course materials (PDF, DOCX, TXT), ask questions grounded strictly in their own documents using Retrieval-Augmented Generation (RAG), generate interactive multiple-choice quizzes with Google Gemini, and track learning performance over time.

---

## Features

- **JWT Authentication & Security**: User registration, login, bcrypt password hashing, protected routes, Helmet security headers, CORS restrictions, rate limiting, and per-user data ownership verification.
- **Study Notes Management**: Full CRUD operations for structured notes with subject, category, tag organization, search, and filtering.
- **Document Upload & Indexing**: Upload PDF, DOCX, and TXT files (up to 10MB). Text is extracted (`pdf-parse`, `mammoth`, UTF-8), split into overlapping chunks, embedded via Google Gemini, and stored in MongoDB for vector retrieval.
- **RAG AI Study Chatbot**: Answers student questions using retrieved document chunks from MongoDB Atlas Vector Search (with automatic cosine similarity fallback for local/in-memory MongoDB), cites source documents (`fileName`, `chunkIndex`, snippet), maintains conversation history, and avoids unsupported claims.
- **AI Quiz Generator & Interactive Grading**: Generates 4-option multiple-choice quizzes at Easy, Medium, or Hard difficulty from uploaded documents. Correct answers and explanations are never exposed to the frontend before submission.
- **Performance Analytics & Dashboard**: Recharts visualizations for score trends, subject-wise averages, attempt history, and recent study activities.
- **Redis Caching with Graceful Fallback**: Caches dashboard statistics, performance analytics, notes lists, document lists, quiz lists, and quiz templates with TTL expiration and automatic invalidation on CRUD changes. Falls back gracefully to MongoDB when Redis is unavailable.

---

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router DOM, Axios, Recharts, Lucide React, React Hot Toast
- **Backend**: Node.js, Express.js, Mongoose ODM, Express Validator, Multer, Helmet, Morgan, Express Rate Limit
- **Database**: MongoDB Atlas & MongoDB Atlas Vector Search
- **Caching**: Redis (`ioredis`)
- **AI Integration**: Google Gemini API (`@google/genai`)
- **Testing**: Jest, Supertest, `mongodb-memory-server`
- **CI/CD & Deployment**: GitHub Actions, Vercel (Frontend), Render (Backend)

---

## Architecture

```text
React + Vite (Vercel)
        │  HTTPS / REST + Bearer JWT
        ▼
Express.js API (Render)
  ├── Auth, Notes, Documents, AI Chat, Quiz, Analytics Routes
  ├── Redis Cache Layer (ioredis) ──► TTL + Pattern Invalidation + Graceful Fallback
  ├── RAG Pipeline
  │     ├── Text Extraction (pdf-parse / mammoth / UTF-8)
  │     ├── Overlapping Chunker
  │     └── Vector Retriever ($vectorSearch + cosine fallback)
  ├── Google Gemini SDK (@google/genai)
  │     ├── gemini-embedding-001 (Document & Query Embeddings)
  │     └── gemini-3.5-flash-lite (Grounded Chat & Quiz Generation)
  └── MongoDB Atlas (Mongoose Models + Vector Search Index)
```

---

## Folder Structure

```text
ai-study-assistant/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   │   ├── ai/
│   │   ├── cache/
│   │   └── rag/
│   ├── tests/
│   ├── utils/
│   ├── app.js
│   ├── server.js
│   ├── jest.config.js
│   └── package.json
├── .github/
│   └── workflows/
│       └── ci-cd.yml
├── .env.example
├── .gitignore
├── render.yaml
├── vercel.json
└── README.md
```

---

## Prerequisites

- Node.js 20+ and npm 10+
- MongoDB Atlas cluster (or local MongoDB 7+)
- Redis instance (Redis Cloud, Upstash, or local Redis)
- Google Gemini API key from [Google AI Studio](https://aistudio.google.com/)

---

## Environment Variable Setup

Copy `.env.example` into `backend/.env` and configure your credentials:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/ai-study-assistant?retryWrites=true&w=majority
REDIS_URL=redis://localhost:6379
GEMINI_API_KEY=your_google_gemini_api_key
JWT_SECRET=replace_with_a_strong_64_character_random_secret
CLIENT_URL=http://localhost:5173
VITE_API_URL=http://localhost:5000/api
```

For production frontend deployments on Vercel, set:

```env
VITE_API_URL=https://<your-render-backend>.onrender.com/api
```

---

## MongoDB & Atlas Vector Search Configuration

1. Create a cluster in **MongoDB Atlas** and replace `<username>`, `<password>`, and `<cluster>` in `MONGODB_URI`.
2. In Atlas Search / Vector Search, create a Vector Search Index named `vector_index` on the `documentchunks` collection:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 3072,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "userId"
    },
    {
      "type": "filter",
      "path": "documentId"
    }
  ]
}
```

> When running against local MongoDB or `mongodb-memory-server` without Atlas Vector Search, the retriever automatically detects unsupported `$vectorSearch` stages and falls back to cosine similarity over the user's chunks in MongoDB.

---

## Redis Configuration

Set `REDIS_URL` to your local Redis (`redis://localhost:6379`) or hosted Redis connection string.

Cached namespaces:
- `dashboard:<userId>` (120s TTL)
- `performance:<userId>` (120s TTL)
- `notes:<userId>:<queryHash>` (180s TTL)
- `documents:<userId>` (180s TTL)
- `quizzes:<userId>` (180s TTL)
- `quiz:template:<documentId>:<subject>:<difficulty>:<count>` (300s TTL)

Sensitive user data (passwords, JWT secrets) is never stored in Redis. If Redis is temporarily unavailable, requests fall back cleanly to MongoDB.

---

## Gemini API Setup

1. Generate an API key in Google AI Studio.
2. Set `GEMINI_API_KEY` in `backend/.env` (and in Render/GitHub Secrets for production).
3. Optional model overrides:
   - `GEMINI_CHAT_MODEL` (defaults to `gemini-3.5-flash-lite`)
   - `GEMINI_EMBED_MODEL` (defaults to `gemini-embedding-001`)

---

## Installation & Local Startup

### 1. Install Dependencies

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. Start the Backend API

```bash
cd backend
npm run dev
```

The API runs on `http://localhost:5000` with health check at `GET /api/health`.

### 3. Start the Frontend App

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://localhost:5000`.

---

## Testing & Jest Coverage

Backend unit and Supertest integration tests use `mongodb-memory-server`, mocked Gemini SDK calls, and an in-memory Redis mock.

```bash
cd backend

# Run all tests sequentially
npm test

# Watch mode
npm run test:watch

# Run tests with coverage report
npm run test:coverage

# Lint backend and frontend
npm run lint
cd ../frontend && npm run lint
```

Coverage reports are generated in `backend/coverage/` (`text`, `lcov`, and `json-summary`).

---

## CI/CD Pipeline (GitHub Actions)

The workflow in `.github/workflows/ci-cd.yml` runs automatically on pushes to `main` and pull requests targeting `main`:

1. Installs frontend and backend dependencies (`npm ci`).
2. Runs ESLint across both `backend` and `frontend`.
3. Runs the Jest + Supertest test suite and uploads coverage artifacts.
4. Builds the frontend Vite production bundle.
5. Starts the backend against MongoDB and Redis service containers and verifies `GET /api/health`.
6. On `main` push after CI passes, triggers Render backend deployment (`deploy-backend`) and Vercel frontend deployment (`deploy-frontend`).

### Required GitHub Secrets

- `MONGODB_URI`
- `REDIS_URL`
- `GEMINI_API_KEY`
- `JWT_SECRET`
- `RENDER_DEPLOY_HOOK`
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

---

## Deployment

### Backend on Render (`render.yaml`)

1. Create a Web Service on Render connected to this repository (`rootDir: backend`).
2. Build Command: `npm install` | Start Command: `npm start` | Health Check Path: `/api/health`.
3. Set `MONGODB_URI`, `REDIS_URL`, `GEMINI_API_KEY`, `JWT_SECRET`, and `CLIENT_URL` (your Vercel URL).
4. Copy the Render Deploy Hook URL into GitHub Secret `RENDER_DEPLOY_HOOK`.

### Frontend on Vercel (`vercel.json`)

1. Import the repository into Vercel (uses `vercel.json` for Vite build and SPA routing rewrites).
2. Set `VITE_API_URL` to `https://<your-render-service>.onrender.com/api`.
3. Add `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` to GitHub Secrets for automated CI/CD deployments.

---

## REST API Reference

### Health
- `GET /api/health` — Returns service uptime and MongoDB/Redis status.

### Authentication
- `POST /api/auth/register` — Register user (`name`, `email`, `password`, optional `studyGoal`).
- `POST /api/auth/login` — Authenticate and receive JWT token.
- `GET /api/auth/profile` — Get authenticated user profile.
- `PUT /api/auth/profile` — Update `name` and `studyGoal`.

### Notes (Bearer JWT required)
- `POST /api/notes` — Create a note (`title`, `subject`, `category`, `content`, `tags`).
- `GET /api/notes` — List notes (query params: `search`, `subject`, `category`, `tag`).
- `GET /api/notes/:id` — Get note by ID.
- `PUT /api/notes/:id` — Update note by ID.
- `DELETE /api/notes/:id` — Delete note by ID.

### Documents (Bearer JWT required)
- `POST /api/documents/upload` — Upload `file` (`multipart/form-data`, `.pdf`/`.docx`/`.txt`) and optional `subject`.
- `GET /api/documents` — List uploaded documents.
- `GET /api/documents/:id` — Get document metadata and extracted text.
- `DELETE /api/documents/:id` — Delete document and its indexed chunks.

### AI RAG Chat (Bearer JWT required)
- `POST /api/ai/chat` — Ask `question` (optional `documentId`, `chatId`, `newChat`). Returns grounded answer and cited `sources`.
- `GET /api/ai/chat/history` — List conversation histories (optional `documentId`, `chatId`).
- `DELETE /api/ai/chat/history/:id` — Delete a conversation.

### Quiz (Bearer JWT required)
- `POST /api/quiz/generate` — Generate MCQ quiz (`documentId`, `subject`, `difficulty`, `numQuestions`). Correct answers are omitted.
- `GET /api/quiz` — List generated quizzes (correct answers omitted).
- `GET /api/quiz/:id` — Get quiz questions for taking a quiz (correct answers omitted).
- `POST /api/quiz/:id/submit` — Submit `answers`, grade quiz, store attempt, and return review with explanations.
- `GET /api/quiz/attempts/:attemptId` — Retrieve completed attempt review and explanations.

### Analytics (Bearer JWT required)
- `GET /api/analytics/dashboard` — Dashboard totals, score trend, subject breakdown, and recent activity.
- `GET /api/analytics/performance` — Detailed quiz history, progress timeline, and subject/difficulty breakdowns.

