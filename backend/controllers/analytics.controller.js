const Note = require('../models/Note');
const Document = require('../models/Document');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const ChatHistory = require('../models/ChatHistory');
const redisService = require('../services/cache/redis.service');

async function getDashboardAnalytics(req, res, next) {
  try {
    const userId = req.user._id;
    const cacheKey = `dashboard:${String(userId)}`;

    const cached = await redisService.get(cacheKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        stats: cached,
        cached: true,
      });
    }

    const [
      totalNotes,
      totalDocuments,
      totalQuizzesGenerated,
      recentNotes,
      recentDocuments,
      attempts,
      recentChats,
    ] = await Promise.all([
      Note.countDocuments({ userId }),
      Document.countDocuments({ userId }),
      Quiz.countDocuments({ userId }),
      Note.find({ userId }).sort({ updatedAt: -1 }).limit(4).select('title subject updatedAt').lean(),
      Document.find({ userId })
        .sort({ createdAt: -1 })
        .limit(4)
        .select('fileName fileType processingStatus createdAt')
        .lean(),
      QuizAttempt.find({ userId })
        .populate('quizId', 'title subject difficulty')
        .sort({ completedAt: -1 })
        .lean(),
      ChatHistory.find({ userId })
        .sort({ updatedAt: -1 })
        .limit(4)
        .select('title updatedAt')
        .lean(),
    ]);

    const totalQuizzesCompleted = attempts.length;
    const averageQuizScore =
      totalQuizzesCompleted > 0
        ? Number(
            (
              attempts.reduce((sum, a) => sum + (a.percentage || 0), 0) /
              totalQuizzesCompleted
            ).toFixed(1)
          )
        : 0;

    const scoreTrend = attempts
      .slice(0, 10)
      .reverse()
      .map((a, idx) => ({
        name: `#${idx + 1}`,
        date: new Date(a.completedAt).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        percentage: a.percentage,
        subject: a.quizId?.subject || 'General',
        quizTitle: a.quizId?.title || 'Quiz',
      }));

    const subjectMap = new Map();
    attempts.forEach((a) => {
      const subject = a.quizId?.subject || 'General';
      const entry = subjectMap.get(subject) || { subject, total: 0, count: 0 };
      entry.total += a.percentage || 0;
      entry.count += 1;
      subjectMap.set(subject, entry);
    });

    const subjectBreakdown = Array.from(subjectMap.values()).map((item) => ({
      subject: item.subject,
      averageScore: Number((item.total / item.count).toFixed(1)),
      attempts: item.count,
    }));

    const recentActivities = [
      ...recentNotes.map((n) => ({
        id: `note-${n._id}`,
        type: 'note',
        title: `Updated note "${n.title}"`,
        subtitle: n.subject,
        timestamp: n.updatedAt,
      })),
      ...recentDocuments.map((d) => ({
        id: `doc-${d._id}`,
        type: 'document',
        title: `Uploaded ${d.fileName}`,
        subtitle: `${d.fileType.toUpperCase()} • ${d.processingStatus}`,
        timestamp: d.createdAt,
      })),
      ...attempts.slice(0, 4).map((a) => ({
        id: `quiz-${a._id}`,
        type: 'quiz',
        title: `Completed ${a.quizId?.title || 'Study Quiz'}`,
        subtitle: `Score: ${a.score}/${a.totalQuestions} (${a.percentage}%)`,
        timestamp: a.completedAt,
      })),
      ...recentChats.map((c) => ({
        id: `chat-${c._id}`,
        type: 'chat',
        title: `AI Study Chat: ${c.title}`,
        subtitle: 'RAG Conversation',
        timestamp: c.updatedAt,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 8);

    const stats = {
      totalNotes,
      totalDocuments,
      totalQuizzesGenerated,
      totalQuizzesCompleted,
      averageQuizScore,
      scoreTrend,
      subjectBreakdown,
      recentActivities,
    };

    await redisService.set(cacheKey, stats, 120);

    return res.status(200).json({
      success: true,
      stats,
      cached: false,
    });
  } catch (error) {
    return next(error);
  }
}

async function getPerformanceAnalytics(req, res, next) {
  try {
    const userId = req.user._id;
    const cacheKey = `performance:${String(userId)}`;

    const cached = await redisService.get(cacheKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        performance: cached,
        cached: true,
      });
    }

    const attempts = await QuizAttempt.find({ userId })
      .populate('quizId', 'title subject difficulty')
      .sort({ completedAt: -1 })
      .lean();

    const totalAttempts = attempts.length;
    const averagePercentage =
      totalAttempts > 0
        ? Number(
            (attempts.reduce((s, a) => s + a.percentage, 0) / totalAttempts).toFixed(1)
          )
        : 0;
    const highestScore =
      totalAttempts > 0 ? Math.max(...attempts.map((a) => a.percentage)) : 0;
    const lowestScore =
      totalAttempts > 0 ? Math.min(...attempts.map((a) => a.percentage)) : 0;

    const subjectStats = new Map();
    const difficultyStats = new Map();

    attempts.forEach((a) => {
      const subject = a.quizId?.subject || 'General';
      const difficulty = a.quizId?.difficulty || 'Medium';

      const sEntry = subjectStats.get(subject) || {
        subject,
        attempts: 0,
        totalPercentage: 0,
        bestScore: 0,
      };
      sEntry.attempts += 1;
      sEntry.totalPercentage += a.percentage;
      sEntry.bestScore = Math.max(sEntry.bestScore, a.percentage);
      subjectStats.set(subject, sEntry);

      const dEntry = difficultyStats.get(difficulty) || {
        difficulty,
        attempts: 0,
        totalPercentage: 0,
      };
      dEntry.attempts += 1;
      dEntry.totalPercentage += a.percentage;
      difficultyStats.set(difficulty, dEntry);
    });

    const subjectPerformance = Array.from(subjectStats.values()).map((item) => ({
      subject: item.subject,
      attempts: item.attempts,
      averagePercentage: Number((item.totalPercentage / item.attempts).toFixed(1)),
      bestScore: item.bestScore,
    }));

    const difficultyPerformance = Array.from(difficultyStats.values()).map((item) => ({
      difficulty: item.difficulty,
      attempts: item.attempts,
      averagePercentage: Number((item.totalPercentage / item.attempts).toFixed(1)),
    }));

    const quizHistory = attempts.map((a) => ({
      _id: a._id,
      quizId: a.quizId?._id || a.quizId,
      title: a.quizId?.title || 'Deleted Quiz',
      subject: a.quizId?.subject || 'General',
      difficulty: a.quizId?.difficulty || 'Medium',
      score: a.score,
      totalQuestions: a.totalQuestions,
      percentage: a.percentage,
      completedAt: a.completedAt,
    }));

    const progressTimeline = [...quizHistory]
      .reverse()
      .map((item, idx) => ({
        attempt: `Quiz ${idx + 1}`,
        date: new Date(item.completedAt).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        percentage: item.percentage,
        subject: item.subject,
        title: item.title,
      }));

    const performance = {
      totalAttempts,
      averagePercentage,
      highestScore,
      lowestScore,
      subjectPerformance,
      difficultyPerformance,
      progressTimeline,
      quizHistory,
    };

    await redisService.set(cacheKey, performance, 120);

    return res.status(200).json({
      success: true,
      performance,
      cached: false,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getDashboardAnalytics,
  getPerformanceAnalytics,
};

