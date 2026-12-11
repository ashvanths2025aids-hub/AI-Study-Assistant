const mongoose = require('mongoose');
const Document = require('../../models/Document');
const DocumentChunk = require('../../models/DocumentChunk');
const { splitIntoChunks } = require('./chunker');
const geminiService = require('../ai/gemini.service');

function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = Number(vecA[i]) || 0;
    const b = Number(vecB[i]) || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

async function ingestDocumentChunks({ document, text }) {
  const chunks = splitIntoChunks(text);
  if (chunks.length === 0) {
    throw new Error('No readable chunks could be produced from the document');
  }

  const chunkDocs = [];
  for (const chunk of chunks) {
    const embedding = await geminiService.generateEmbedding(chunk.chunkText);
    chunkDocs.push({
      documentId: document._id,
      userId: document.userId,
      chunkText: chunk.chunkText,
      embedding,
      chunkIndex: chunk.chunkIndex,
    });
  }

  await DocumentChunk.insertMany(chunkDocs);

  document.processingStatus = 'completed';
  document.chunkCount = chunkDocs.length;
  document.errorMessage = '';
  await document.save();

  return chunkDocs.length;
}

async function vectorSearchViaAtlas({ userId, queryEmbedding, documentId, topK }) {
  const filter = {
    userId: new mongoose.Types.ObjectId(String(userId)),
  };
  if (documentId) {
    filter.documentId = new mongoose.Types.ObjectId(String(documentId));
  }

  const pipeline = [
    {
      $vectorSearch: {
        index: 'vector_index',
        path: 'embedding',
        queryVector: queryEmbedding,
        numCandidates: Math.max(topK * 10, 50),
        limit: topK,
        filter,
      },
    },
    {
      $project: {
        documentId: 1,
        userId: 1,
        chunkText: 1,
        chunkIndex: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ];

  return DocumentChunk.aggregate(pipeline);
}

async function vectorSearchInMemory({ userId, queryEmbedding, documentId, topK }) {
  const filter = { userId };
  if (documentId) {
    filter.documentId = documentId;
  }

  const chunks = await DocumentChunk.find(filter)
    .select('documentId userId chunkText chunkIndex embedding')
    .lean();

  return chunks
    .map((chunk) => ({
      _id: chunk._id,
      documentId: chunk.documentId,
      userId: chunk.userId,
      chunkText: chunk.chunkText,
      chunkIndex: chunk.chunkIndex,
      score: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

async function retrieveRelevantChunks({
  userId,
  query,
  documentId = null,
  topK = 5,
  minScore = 0.2,
}) {
  const queryEmbedding = await geminiService.generateEmbedding(query);

  let results = [];
  try {
    results = await vectorSearchViaAtlas({ userId, queryEmbedding, documentId, topK });
  } catch {
    results = await vectorSearchInMemory({ userId, queryEmbedding, documentId, topK });
  }

  // Filter out weak matches
  const filtered = results.filter((item) => (item.score ?? 0) >= minScore);
  if (filtered.length === 0) {
    return [];
  }

  const docIds = [...new Set(filtered.map((r) => String(r.documentId)))];
  const docs = await Document.find({ _id: { $in: docIds }, userId })
    .select('fileName subject')
    .lean();
  const docMap = new Map(docs.map((d) => [String(d._id), d]));

  return filtered.map((chunk) => {
    const docMeta = docMap.get(String(chunk.documentId));
    return {
      _id: chunk._id,
      documentId: chunk.documentId,
      fileName: docMeta?.fileName || 'Study Document',
      chunkIndex: chunk.chunkIndex,
      chunkText: chunk.chunkText,
      score: Number((chunk.score || 0).toFixed(4)),
    };
  });
}

module.exports = {
  cosineSimilarity,
  ingestDocumentChunks,
  vectorSearchViaAtlas,
  vectorSearchInMemory,
  retrieveRelevantChunks,
};

