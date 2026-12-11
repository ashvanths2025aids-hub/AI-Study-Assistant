/**
 * Splits extracted document text into overlapping chunks, attempting to break
 * on paragraph, sentence, or whitespace boundaries for higher retrieval quality.
 */
function splitIntoChunks(text, chunkSize = 800, overlap = 150) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return [];

  const safeChunkSize = Math.max(100, chunkSize);
  const safeOverlap = Math.min(Math.max(0, overlap), Math.floor(safeChunkSize / 2));

  if (cleanText.length <= safeChunkSize) {
    return [{ chunkIndex: 0, chunkText: cleanText }];
  }

  const chunks = [];
  let start = 0;
  let chunkIndex = 0;

  while (start < cleanText.length) {
    let end = Math.min(start + safeChunkSize, cleanText.length);

    if (end < cleanText.length) {
      const slice = cleanText.slice(start, end);
      const minBreak = Math.floor(safeChunkSize * 0.5);

      const paragraphBreak = slice.lastIndexOf('\n\n');
      const sentenceBreak = Math.max(
        slice.lastIndexOf('. '),
        slice.lastIndexOf('? '),
        slice.lastIndexOf('! ')
      );
      const wordBreak = slice.lastIndexOf(' ');

      if (paragraphBreak >= minBreak) {
        end = start + paragraphBreak + 2;
      } else if (sentenceBreak >= minBreak) {
        end = start + sentenceBreak + 2;
      } else if (wordBreak >= minBreak) {
        end = start + wordBreak + 1;
      }
    }

    const chunkText = cleanText.slice(start, end).trim();
    if (chunkText) {
      chunks.push({ chunkIndex, chunkText });
      chunkIndex += 1;
    }

    if (end >= cleanText.length) {
      break;
    }

    const nextStart = end - safeOverlap;
    start = nextStart > start ? nextStart : end;
  }

  return chunks;
}

module.exports = { splitIntoChunks };

