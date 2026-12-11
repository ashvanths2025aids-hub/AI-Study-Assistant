const express = require('express');
const { body, param } = require('express-validator');
const aiController = require('../controllers/ai.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validateRequest } = require('../middleware/validate.middleware');

const router = express.Router();

router.use(authenticate);

router.post(
  '/chat',
  [
    body('question').trim().notEmpty().withMessage('Question cannot be empty.'),
    body('documentId')
      .optional({ values: 'falsy' })
      .isMongoId()
      .withMessage('Invalid document ID.'),
    body('chatId')
      .optional({ values: 'falsy' })
      .isMongoId()
      .withMessage('Invalid chat ID.'),
    validateRequest,
  ],
  aiController.chatWithDocuments
);

router.get('/chat/history', aiController.getChatHistory);

router.delete(
  '/chat/history/:id',
  [param('id').isMongoId().withMessage('Invalid chat ID.'), validateRequest],
  aiController.deleteChatHistory
);

module.exports = router;

