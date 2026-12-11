const express = require('express');
const { body, param } = require('express-validator');
const notesController = require('../controllers/notes.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validateRequest } = require('../middleware/validate.middleware');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  [
    body('title').trim().notEmpty().withMessage('Note title is required.'),
    body('subject').trim().notEmpty().withMessage('Subject is required.'),
    body('content').trim().notEmpty().withMessage('Note content is required.'),
    body('tags').optional().isArray().withMessage('Tags must be an array.'),
    validateRequest,
  ],
  notesController.createNote
);

router.get('/', notesController.getNotes);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid note ID.'), validateRequest],
  notesController.getNoteById
);

router.put(
  '/:id',
  [
    param('id').isMongoId().withMessage('Invalid note ID.'),
    body('title').optional().trim().notEmpty().withMessage('Title cannot be empty.'),
    body('subject').optional().trim().notEmpty().withMessage('Subject cannot be empty.'),
    body('content').optional().trim().notEmpty().withMessage('Content cannot be empty.'),
    body('tags').optional().isArray().withMessage('Tags must be an array.'),
    validateRequest,
  ],
  notesController.updateNote
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid note ID.'), validateRequest],
  notesController.deleteNote
);

module.exports = router;

