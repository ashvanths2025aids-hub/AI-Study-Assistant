const express = require('express');
const { param } = require('express-validator');
const documentsController = require('../controllers/documents.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { upload } = require('../middleware/upload.middleware');
const { validateRequest } = require('../middleware/validate.middleware');

const router = express.Router();

router.use(authenticate);

router.post('/upload', upload.single('file'), documentsController.uploadDocument);

router.get('/', documentsController.getDocuments);

router.get(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid document ID.'), validateRequest],
  documentsController.getDocumentById
);

router.delete(
  '/:id',
  [param('id').isMongoId().withMessage('Invalid document ID.'), validateRequest],
  documentsController.deleteDocument
);

module.exports = router;

