const crypto = require('crypto');
const Note = require('../models/Note');
const redisService = require('../services/cache/redis.service');

function buildNotesCacheKey(userId, query) {
  const normalized = JSON.stringify({
    search: query.search || '',
    subject: query.subject || '',
    category: query.category || '',
    tag: query.tag || '',
  });
  const hash = crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 12);
  return `notes:${String(userId)}:${hash}`;
}

async function invalidateNotesCaches(userId) {
  await Promise.all([
    redisService.delByPattern(`notes:${String(userId)}:*`),
    redisService.invalidateUserAnalytics(userId),
  ]);
}

async function createNote(req, res, next) {
  try {
    const { title, subject, category, content, tags } = req.body;

    const note = await Note.create({
      userId: req.user._id,
      title,
      subject,
      category: category || 'General',
      content,
      tags: Array.isArray(tags) ? tags : [],
    });

    await invalidateNotesCaches(req.user._id);

    return res.status(201).json({
      success: true,
      message: 'Note created successfully.',
      note,
    });
  } catch (error) {
    return next(error);
  }
}

async function getNotes(req, res, next) {
  try {
    const { search, subject, category, tag } = req.query;
    const cacheKey = buildNotesCacheKey(req.user._id, req.query);

    const cached = await redisService.get(cacheKey);
    if (cached) {
      return res.status(200).json({
        success: true,
        notes: cached.notes,
        subjects: cached.subjects,
        cached: true,
      });
    }

    const filter = { userId: req.user._id };

    if (subject && subject !== 'All') {
      filter.subject = String(subject).trim();
    }
    if (category && category !== 'All') {
      filter.category = String(category).trim();
    }
    if (tag) {
      filter.tags = String(tag).trim();
    }
    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { title: regex },
        { subject: regex },
        { category: regex },
        { content: regex },
        { tags: regex },
      ];
    }

    const [notes, subjects] = await Promise.all([
      Note.find(filter).sort({ updatedAt: -1 }).lean(),
      Note.distinct('subject', { userId: req.user._id }),
    ]);

    await redisService.set(cacheKey, { notes, subjects }, 180);

    return res.status(200).json({
      success: true,
      notes,
      subjects,
      cached: false,
    });
  } catch (error) {
    return next(error);
  }
}

async function getNoteById(req, res, next) {
  try {
    const note = await Note.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!note) {
      return res.status(404).json({
        success: false,
        message: 'Note not found.',
      });
    }

    return res.status(200).json({
      success: true,
      note,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateNote(req, res, next) {
  try {
    const { title, subject, category, content, tags } = req.body;

    const note = await Note.findOne({ _id: req.params.id, userId: req.user._id });
    if (!note) {
      return res.status(404).json({
        success: false,
        message: 'Note not found.',
      });
    }

    if (title !== undefined) note.title = title;
    if (subject !== undefined) note.subject = subject;
    if (category !== undefined) note.category = category;
    if (content !== undefined) note.content = content;
    if (tags !== undefined) note.tags = Array.isArray(tags) ? tags : [];

    await note.save();
    await invalidateNotesCaches(req.user._id);

    return res.status(200).json({
      success: true,
      message: 'Note updated successfully.',
      note,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteNote(req, res, next) {
  try {
    const deleted = await Note.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Note not found.',
      });
    }

    await invalidateNotesCaches(req.user._id);

    return res.status(200).json({
      success: true,
      message: 'Note deleted successfully.',
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createNote,
  getNotes,
  getNoteById,
  updateNote,
  deleteNote,
};

