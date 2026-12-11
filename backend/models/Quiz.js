const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: true,
      trim: true,
    },
    options: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 4,
        message: 'Each question must have exactly 4 options',
      },
    },
    correctAnswerIndex: {
      type: Number,
      required: true,
      min: 0,
      max: 3,
    },
    explanation: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const quizSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    required: true,
    index: true,
  },
  title: {
    type: String,
    trim: true,
    default: 'AI Study Quiz',
  },
  subject: {
    type: String,
    required: true,
    trim: true,
  },
  difficulty: {
    type: String,
    enum: ['Easy', 'Medium', 'Hard'],
    required: true,
  },
  questions: {
    type: [questionSchema],
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

quizSchema.index({ userId: 1, createdAt: -1 });

/**
 * Returns a copy of the quiz with correctAnswerIndex and explanation removed
 * so answers are never exposed to the frontend before submission.
 */
quizSchema.methods.toPublicJSON = function toPublicJSON() {
  const obj = this.toObject();
  return {
    _id: obj._id,
    userId: obj.userId,
    documentId: obj.documentId,
    title: obj.title,
    subject: obj.subject,
    difficulty: obj.difficulty,
    questionCount: obj.questions.length,
    questions: obj.questions.map((q, index) => ({
      index,
      question: q.question,
      options: q.options,
    })),
    createdAt: obj.createdAt,
  };
};

module.exports = mongoose.model('Quiz', quizSchema);

