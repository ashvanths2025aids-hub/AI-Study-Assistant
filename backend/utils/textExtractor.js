const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

function resolveFileType(file) {
  if (!file) {
    throw new Error('No file provided');
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported file extension. Only PDF, DOCX, and TXT files are allowed.');
  }

  if (mime && !ALLOWED_MIME_TYPES.has(mime) && mime !== 'application/octet-stream') {
    throw new Error('Unsupported file MIME type. Only PDF, DOCX, and TXT files are allowed.');
  }

  return ext.slice(1);
}

function normalizeText(rawText) {
  return String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractTextFromFile(file) {
  const fileType = resolveFileType(file);
  if (!file.buffer || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new Error('Uploaded file is empty');
  }

  let extracted = '';
  if (fileType === 'pdf') {
    const data = await pdfParse(file.buffer);
    extracted = data.text || '';
  } else if (fileType === 'docx') {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    extracted = result.value || '';
  } else if (fileType === 'txt') {
    extracted = file.buffer.toString('utf8');
  }

  const normalized = normalizeText(extracted);
  if (!normalized) {
    throw new Error('Could not extract readable text from the uploaded document');
  }

  return {
    fileType,
    text: normalized,
  };
}

module.exports = {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  resolveFileType,
  normalizeText,
  extractTextFromFile,
};

