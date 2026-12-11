const ChatHistory = require('../models/ChatHistory');
const Document = require('../models/Document');
const { retrieveRelevantChunks } = require('../services/rag/retriever');
const geminiService = require('../services/ai/gemini.service');
const redisService = require('../services/cache/redis.service');

const NO_CONTEXT_RESPONSE =
  'I could not find relevant information in your uploaded study materials to answer that question. Please upload or select a relevant document, or try rephrasing your question.';

async function chatWithDocuments(req, res, next) {
  try {
    const { question, documentId, chatId, newChat } = req.body;
    const trimmedQuestion = String(question || '').trim();

    let selectedDoc = null;
    if (documentId) {
      selectedDoc = await Document.findOne({ _id: documentId, userId: req.user._id }).lean();
      if (!selectedDoc) {
        return res.status(404).json({
          success: false,
          message: 'Selected document not found.',
        });
      }
    }

    let chatDoc = null;
    if (chatId && !newChat) {
      chatDoc = await ChatHistory.findOne({ _id: chatId, userId: req.user._id });
      if (!chatDoc) {
        return res.status(404).json({
          success: false,
          message: 'Chat conversation not found.',
        });
      }
    }

    if (!chatDoc) {
      chatDoc = new ChatHistory({
        userId: req.user._id,
        documentId: selectedDoc ? selectedDoc._id : null,
        title: trimmedQuestion.slice(0, 60) || 'Study Chat',
        messages: [],
      });
    }

    const relevantChunks = await retrieveRelevantChunks({
      userId: req.user._id,
      query: trimmedQuestion,
      documentId: selectedDoc ? selectedDoc._id : null,
      topK: 5,
    });

    let answer = '';
    let sources = [];
    let grounded = false;

    if (relevantChunks.length === 0) {
      answer = NO_CONTEXT_RESPONSE;
      grounded = false;
    } else {
      answer = await geminiService.generateRagAnswer({
        question: trimmedQuestion,
        contextChunks: relevantChunks,
        conversationHistory: chatDoc.messages,
      });

      sources = relevantChunks.map((chunk) => ({
        documentId: chunk.documentId,
        fileName: chunk.fileName,
        chunkIndex: chunk.chunkIndex,
        snippet:
          chunk.chunkText.length > 180
            ? `${chunk.chunkText.slice(0, 180)}...`
            : chunk.chunkText,
        score: chunk.score,
      }));
      grounded = true;
    }

    chatDoc.messages.push(
      { role: 'user', content: trimmedQuestion, sources: [] },
      { role: 'assistant', content: answer, sources }
    );

    if (chatDoc.messages.length === 2) {
      chatDoc.title = trimmedQuestion.slice(0, 60);
    }

    await chatDoc.save();
    await redisService.invalidateUserAnalytics(req.user._id);

    return res.status(200).json({
      success: true,
      chatId: chatDoc._id,
      answer,
      sources,
      grounded,
      chat: chatDoc,
    });
  } catch (error) {
    return next(error);
  }
}

async function getChatHistory(req, res, next) {
  try {
    const { documentId, chatId } = req.query;
    const filter = { userId: req.user._id };
    if (documentId) filter.documentId = documentId;
    if (chatId) filter._id = chatId;

    const conversations = await ChatHistory.find(filter)
      .populate('documentId', 'fileName subject')
      .sort({ updatedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      conversations,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteChatHistory(req, res, next) {
  try {
    const deleted = await ChatHistory.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Chat conversation not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Chat conversation deleted successfully.',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  chatWithDocuments,
  getChatHistory,
  deleteChatHistory,
  NO_CONTEXT_RESPONSE,
};

