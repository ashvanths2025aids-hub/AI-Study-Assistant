const multer = require('multer');
const path = require('path');
const { ALLOWED_EXTENSIONS, ALLOWED_MIME_TYPES } = require('../utils/textExtractor');

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error('Invalid file type. Only PDF, DOCX, and TXT files are supported.');
    err.statusCode = 400;
    return cb(err, false);
  }

  if (mime && !ALLOWED_MIME_TYPES.has(mime) && mime !== 'application/octet-stream') {
    const err = new Error('Invalid file MIME type. Only PDF, DOCX, and TXT files are supported.');
    err.statusCode = 400;
    return cb(err, false);
  }

  return cb(null, true);
}

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter,
});

module.exports = {
  upload,
  MAX_FILE_SIZE_BYTES,
};

