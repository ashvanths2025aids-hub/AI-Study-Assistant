const Document = require('../models/Document');
const DocumentChunk = require('../models/DocumentChunk');
const { extractTextFromFile } = require('../utils/textExtractor');
const { ingestDocumentChunks } = require('../services/rag/retriever');
const redisService = require('../services/cache/redis.service');

async function invalidateDocumentCaches(userId) {
  await Promise.all([
    redisService.del(`documents:${String(userId)}`),
    redisService.invalidateUserAnalytics(userId),
  ]);
}

async function uploadDocument(req, res, next) {
  let document = null;
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please attach a PDF, DOCX, or TXT file to upload.',
      });
    }

    let extracted;
    try {
      extracted = await extractTextFromFile(req.file);
    } catch (extractError) {
      return res.status(400).json({
        success: false,
        message: extractError.message,
      });
    }

    const subject = req.body?.subject ? String(req.body.subject).trim() : 'General';

    document = await Document.create({
      userId: req.user._id,
      fileName: req.file.originalname,
      fileType: extracted.fileType,
      fileSize: req.file.size || req.file.buffer.length,
      subject,
      extractedText: extracted.text,
      processingStatus: 'processing',
    });

    await ingestDocumentChunks({
      document,
      text: extracted.text,
    });

    await invalidateDocumentCaches(req.user._id);

    return res.status(201).json({
      success: true,
      message: 'Document uploaded and indexed for AI study.',
      document,
    });
  } catch (error) {
    if (document) {
      document.processingStatus = 'failed';
      document.errorMessage = error.message || 'Embedding generation failed';
      await document.save().catch(() => {});
    }
    return next(error);
  }
}

async function getDocuments(req, res, next) {
  try {
    const cacheKey = `documents:${String(req.user._id)}`;
    const cached = await redisService.get(cacheKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        documents: cached,
        cached: true,
      });
    }

    const documents = await Document.find({ userId: req.user._id })
      .select('-extractedText')
      .sort({ createdAt: -1 })
      .lean();

    await redisService.set(cacheKey, documents, 180);

    return res.status(200).json({
      success: true,
      documents,
      cached: false,
    });
  } catch (error) {
    return next(error);
  }
}

async function getDocumentById(req, res, next) {
  try {
    const document = await Document.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    return res.status(200).json({
      success: true,
      document,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteDocument(req, res, next) {
  try {
    const document = await Document.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    await DocumentChunk.deleteMany({
      documentId: document._id,
      userId: req.user._id,
    });

    await invalidateDocumentCaches(req.user._id);

    return res.status(200).json({
      success: true,
      message: 'Document and indexed chunks deleted successfully.',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  uploadDocument,
  getDocuments,
  getDocumentById,
  deleteDocument,
};

