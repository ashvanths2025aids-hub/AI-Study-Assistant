const express = require('express');
const { body, param } = require('express-validator');
const quizController = require('../controllers/quiz.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validateRequest } = require('../middleware/validate.middleware');

const router = express.Router();

router.use(authenticate);

router.post(
  '/generate',
  [
    body('documentId').isMongoId().withMessage('Valid document ID is required.'),
    body('subject').optional().trim().notEmpty().withMessage('Subject cannot be empty.'),
    body('difficulty')
      .optional()
      .isIn(['Easy', 'Medium', 'Hard'])
      .withMessage('Difficulty must be Easy, Medium, or Hard.'),
    body('numQuestions')
      .optional()
      .isInt({ min: 1, max: 20 })
      .withMessage('Number of questions must be between 1 and 20.'),
    validateRequest,
  ],
  quizController.generateQuiz
);

router.get('/', quizController.getQuizzes);

router.get(
  '/attempts/:attemptId',
  [param('attemptId').isMongoId().withMessage('Invalid attempt ID.'), validateRequest],
  quizController.getQuizAttemptById
);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid quiz ID.'), validateRequest],
  quizController.getQuizById
);

router.post(
  '/:id/submit',
  [
    param('id').isMongoId().withMessage('Invalid quiz ID.'),
    body('answers').isArray({ min: 1 }).withMessage('Answers must be a non-empty array.'),
    validateRequest,
  ],
  quizController.submitQuiz
);

module.exports = router;

