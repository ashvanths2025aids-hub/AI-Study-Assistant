const Document = require('../models/Document');
const DocumentChunk = require('../models/DocumentChunk');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const geminiService = require('../services/ai/gemini.service');
const redisService = require('../services/cache/redis.service');

async function generateQuiz(req, res, next) {
  try {
    const {
      documentId,
      subject,
      difficulty = 'Medium',
      numQuestions = 5,
      title,
      bypassCache = false,
    } = req.body;

    const document = await Document.findOne({
      _id: documentId,
      userId: req.user._id,
    }).lean();

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    const questionCount = Math.min(Math.max(parseInt(numQuestions, 10) || 5, 1), 20);
    const cleanSubject = String(subject || document.subject || 'General').trim();
    const cacheKey = `quiz:template:${String(documentId)}:${cleanSubject}:${difficulty}:${questionCount}`;

    let questions = null;
    let cached = false;

    if (!bypassCache) {
      const cachedQuestions = await redisService.get(cacheKey);
      if (Array.isArray(cachedQuestions) && cachedQuestions.length > 0) {
        questions = cachedQuestions;
        cached = true;
      }
    }

    if (!questions) {
      const chunks = await DocumentChunk.find({
        documentId: document._id,
        userId: req.user._id,
      })
        .sort({ chunkIndex: 1 })
        .limit(15)
        .select('chunkText')
        .lean();

      const contextText =
        chunks.length > 0
          ? chunks.map((c) => c.chunkText).join('\n\n')
          : String(document.extractedText || '').slice(0, 12000);

      if (!contextText.trim()) {
        return res.status(400).json({
          success: false,
          message: 'The selected document has no readable text for quiz generation.',
        });
      }

      questions = await geminiService.generateQuizQuestions({
        contextText: contextText.slice(0, 12000),
        subject: cleanSubject,
        difficulty,
        numQuestions: questionCount,
      });

      await redisService.set(cacheKey, questions, 300);
    }

    const quiz = await Quiz.create({
      userId: req.user._id,
      documentId: document._id,
      title: title ? String(title).trim() : `${cleanSubject} (${difficulty}) Quiz`,
      subject: cleanSubject,
      difficulty,
      questions,
    });

    await Promise.all([
      redisService.del(`quizzes:${String(req.user._id)}`),
      redisService.invalidateUserAnalytics(req.user._id),
    ]);

    return res.status(201).json({
      success: true,
      message: 'Quiz generated successfully.',
      quiz: quiz.toPublicJSON(),
      cached,
    });
  } catch (error) {
    return next(error);
  }
}

async function getQuizzes(req, res, next) {
  try {
    const cacheKey = `quizzes:${String(req.user._id)}`;
    const cached = await redisService.get(cacheKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        quizzes: cached,
        cached: true,
      });
    }

    const quizzes = await Quiz.find({ userId: req.user._id })
      .populate('documentId', 'fileName')
      .sort({ createdAt: -1 });

    const sanitized = quizzes.map((q) => {
      const pub = q.toPublicJSON();
      return {
        ...pub,
        documentName: q.documentId?.fileName || 'Document',
      };
    });

    await redisService.set(cacheKey, sanitized, 180);

    return res.status(200).json({
      success: true,
      quizzes: sanitized,
      cached: false,
    });
  } catch (error) {
    return next(error);
  }
}

async function getQuizById(req, res, next) {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.id, userId: req.user._id }).populate(
      'documentId',
      'fileName'
    );

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Quiz not found.',
      });
    }

    const pub = quiz.toPublicJSON();
    return res.status(200).json({
      success: true,
      quiz: {
        ...pub,
        documentName: quiz.documentId?.fileName || 'Document',
      },
    });
  } catch (error) {
    return next(error);
  }
}

function buildReview(quiz, answerRecords) {
  const answerMap = new Map(answerRecords.map((a) => [a.questionIndex, a]));
  return quiz.questions.map((q, idx) => {
    const record = answerMap.get(idx);
    const selectedOption = record ? record.selectedOption : -1;
    const isCorrect = selectedOption === q.correctAnswerIndex;
    return {
      questionIndex: idx,
      question: q.question,
      options: q.options,
      selectedOption,
      correctAnswerIndex: q.correctAnswerIndex,
      isCorrect,
      explanation: q.explanation || '',
    };
  });
}

async function submitQuiz(req, res, next) {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.id, userId: req.user._id });
    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Quiz not found.',
      });
    }

    const { answers } = req.body;
    if (!Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Quiz answers must be a non-empty array.',
      });
    }

    const selectedByIndex = new Map();
    answers.forEach((item, idx) => {
      if (typeof item === 'number') {
        selectedByIndex.set(idx, item);
      } else if (item && typeof item === 'object') {
        const qIdx = Number(item.questionIndex ?? idx);
        const opt = Number(item.selectedOption);
        selectedByIndex.set(qIdx, Number.isInteger(opt) ? opt : -1);
      }
    });

    let score = 0;
    const evaluatedAnswers = quiz.questions.map((q, idx) => {
      const selectedOption = selectedByIndex.has(idx) ? selectedByIndex.get(idx) : -1;
      const safeSelected =
        Number.isInteger(selectedOption) && selectedOption >= 0 && selectedOption <= 3
          ? selectedOption
          : -1;
      const isCorrect = safeSelected === q.correctAnswerIndex;
      if (isCorrect) score += 1;

      return {
        questionIndex: idx,
        selectedOption: safeSelected,
        correctAnswerIndex: q.correctAnswerIndex,
        isCorrect,
      };
    });

    const totalQuestions = quiz.questions.length;
    const percentage = Number(((score / totalQuestions) * 100).toFixed(1));

    const attempt = await QuizAttempt.create({
      userId: req.user._id,
      quizId: quiz._id,
      answers: evaluatedAnswers,
      score,
      totalQuestions,
      percentage,
    });

    await redisService.invalidateUserAnalytics(req.user._id);

    const review = buildReview(quiz, evaluatedAnswers);

    return res.status(201).json({
      success: true,
      message: 'Quiz submitted successfully.',
      attempt,
      quiz: {
        _id: quiz._id,
        title: quiz.title,
        subject: quiz.subject,
        difficulty: quiz.difficulty,
      },
      review,
    });
  } catch (error) {
    return next(error);
  }
}

async function getQuizAttemptById(req, res, next) {
  try {
    const attempt = await QuizAttempt.findOne({
      _id: req.params.attemptId,
      userId: req.user._id,
    }).lean();

    if (!attempt) {
      return res.status(404).json({
        success: false,
        message: 'Quiz attempt not found.',
      });
    }

    const quiz = await Quiz.findOne({ _id: attempt.quizId, userId: req.user._id }).lean();
    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: 'Associated quiz not found.',
      });
    }

    const review = buildReview(quiz, attempt.answers || []);

    return res.status(200).json({
      success: true,
      attempt,
      quiz: {
        _id: quiz._id,
        title: quiz.title,
        subject: quiz.subject,
        difficulty: quiz.difficulty,
      },
      review,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  generateQuiz,
  getQuizzes,
  getQuizById,
  submitQuiz,
  getQuizAttemptById,
};

