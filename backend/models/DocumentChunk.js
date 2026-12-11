const mongoose = require('mongoose');

/**
 * DocumentChunk stores text chunks and dense vector embeddings for RAG.
 * For MongoDB Atlas Vector Search, create a Search Index named "vector_index"
 * on this collection with:
 * {
 *   "fields": [
 *     { "type": "vector", "path": "embedding", "numDimensions": 3072, "similarity": "cosine" },
 *     { "type": "filter", "path": "userId" },
 *     { "type": "filter", "path": "documentId" }
 *   ]
 * }
 */
const documentChunkSchema = new mongoose.Schema({
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    required: true,
    index: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  chunkText: {
    type: String,
    required: true,
  },
  embedding: {
    type: [Number],
    required: true,
    default: [],
  },
  chunkIndex: {
    type: Number,
    required: true,
  },
});

documentChunkSchema.index({ documentId: 1, chunkIndex: 1 });
documentChunkSchema.index({ userId: 1, documentId: 1 });

module.exports = mongoose.model('DocumentChunk', documentChunkSchema);

