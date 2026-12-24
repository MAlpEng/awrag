interface ChunkOptions {
  minChunkSize?: number;
  maxChunkSize?: number;
  overlapSize?: number;
  preserveSentences?: boolean;
}

interface TextChunk {
  content: string;
  index: number;
  startChar: number;
  endChar: number;
  overlapWithPrevious: number;
  overlapWithNext: number;
}

export function chunkText(
  text: string,
  options: ChunkOptions = {}
): TextChunk[] {
  const {
    minChunkSize = 800,
    maxChunkSize = 1200,
    overlapSize = 150,
    preserveSentences = true,
  } = options;

  if (!text || text.length === 0) {
    return [];
  }

  const chunks: TextChunk[] = [];
  let currentPosition = 0;
  let chunkIndex = 0;

  const sentenceEnders = /[.!?]\s+/g;
  const paragraphBreaks = /\n\n+/g;

  while (currentPosition < text.length) {
    let chunkEnd = Math.min(currentPosition + maxChunkSize, text.length);

    if (currentPosition + maxChunkSize < text.length && preserveSentences) {
      const searchText = text.slice(currentPosition, chunkEnd);

      const paragraphMatches = Array.from(searchText.matchAll(paragraphBreaks));
      const lastParagraph = paragraphMatches[paragraphMatches.length - 1];

      if (lastParagraph && lastParagraph.index !== undefined) {
        const paragraphEnd = currentPosition + lastParagraph.index + lastParagraph[0].length;
        if (paragraphEnd >= currentPosition + minChunkSize) {
          chunkEnd = paragraphEnd;
        }
      }

      if (chunkEnd === currentPosition + maxChunkSize) {
        const sentenceMatches = Array.from(searchText.matchAll(sentenceEnders));
        const lastSentence = sentenceMatches[sentenceMatches.length - 1];

        if (lastSentence && lastSentence.index !== undefined) {
          const sentenceEnd = currentPosition + lastSentence.index + lastSentence[0].length;
          if (sentenceEnd >= currentPosition + minChunkSize) {
            chunkEnd = sentenceEnd;
          }
        }
      }

      if (chunkEnd === currentPosition + maxChunkSize) {
        const lastSpace = searchText.lastIndexOf(' ');
        if (lastSpace > minChunkSize - currentPosition) {
          chunkEnd = currentPosition + lastSpace + 1;
        }
      }
    }

    const overlapStart = Math.max(0, currentPosition - overlapSize);
    const overlapEnd = Math.min(text.length, chunkEnd + overlapSize);

    const chunkContent = text.slice(overlapStart, overlapEnd).trim();

    if (chunkContent.length > 0) {
      chunks.push({
        content: chunkContent,
        index: chunkIndex,
        startChar: overlapStart,
        endChar: overlapEnd,
        overlapWithPrevious: currentPosition > 0 ? currentPosition - overlapStart : 0,
        overlapWithNext: overlapEnd - chunkEnd,
      });
      chunkIndex++;
    }

    currentPosition = chunkEnd;
  }

  return chunks;
}

export function calculateChunkStats(chunks: TextChunk[]) {
  if (chunks.length === 0) {
    return {
      totalChunks: 0,
      avgChunkSize: 0,
      minChunkSize: 0,
      maxChunkSize: 0,
      totalOverlap: 0,
      avgOverlap: 0,
    };
  }

  const sizes = chunks.map(c => c.content.length);
  const overlaps = chunks.map(c => c.overlapWithPrevious + c.overlapWithNext);

  return {
    totalChunks: chunks.length,
    avgChunkSize: Math.round(sizes.reduce((a, b) => a + b, 0) / sizes.length),
    minChunkSize: Math.min(...sizes),
    maxChunkSize: Math.max(...sizes),
    totalOverlap: overlaps.reduce((a, b) => a + b, 0),
    avgOverlap: Math.round(overlaps.reduce((a, b) => a + b, 0) / overlaps.length),
  };
}

export function reconstructTextFromChunks(chunks: TextChunk[]): string {
  if (chunks.length === 0) return '';

  const sortedChunks = [...chunks].sort((a, b) => a.index - b.index);

  let reconstructed = '';
  let lastEndChar = 0;

  for (const chunk of sortedChunks) {
    if (chunk.index === 0) {
      reconstructed = chunk.content;
      lastEndChar = chunk.endChar - chunk.overlapWithNext;
    } else {
      const actualContent = chunk.content.slice(chunk.overlapWithPrevious);
      reconstructed += actualContent;
      lastEndChar = chunk.endChar - chunk.overlapWithNext;
    }
  }

  return reconstructed.trim();
}