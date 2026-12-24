// Robust Token-Based Chunking with Diagnostic-First Approach
import { encode, decode } from 'gpt-tokenizer';
import { diagnoseTokenization, progressiveTokenizationTest, memoryMonitor, type DiagnosticResult } from './tokenization-diagnostics';

// Enhanced interfaces
export interface TokenChunk {
  content: string;
  index: number;
  tokenCount: number;
  startToken: number;
  endToken: number;
  method: 'primary' | 'fallback' | 'progressive';
  confidence: 'high' | 'medium' | 'low';
}

export interface TokenChunkOptions {
  maxTokens?: number;
  overlapTokens?: number;
  modelEncoding?: 'cl100k_base' | 'p50k_base' | 'r50k_base';
  enableDiagnostics?: boolean;
  enableProgressiveProcessing?: boolean;
  strictValidation?: boolean;
}

export interface ChunkingResult {
  chunks: TokenChunk[];
  stats: TokenStats;
  diagnostics?: DiagnosticResult;
  method: 'primary' | 'fallback' | 'progressive';
  warnings: string[];
}

export interface TokenStats {
  totalChunks: number;
  avgTokenCount: number;
  minTokenCount: number;
  maxTokenCount: number;
  totalTokens: number;
  successRate: number;
  processingTime: number;
}

/**
 * Main chunking function with diagnostic-first approach
 */
export function chunkTextByTokens(
  text: string,
  options: TokenChunkOptions = {}
): ChunkingResult {
  const {
    maxTokens = 200,        // Industry standard
    overlapTokens = 20,     // Reduced overlap for efficiency
    modelEncoding = 'cl100k_base',
    enableDiagnostics = true,
    enableProgressiveProcessing = true,
    strictValidation = true
  } = options;

  const startTime = Date.now();
  const warnings: string[] = [];

  // Input validation
  if (!text || text.trim().length === 0) {
    return {
      chunks: [],
      stats: getEmptyStats(),
      method: 'primary',
      warnings: ['Empty input text']
    };
  }

  console.log(`[Robust Chunking] Starting tokenization (${text.length} chars, max ${maxTokens} tokens)`);

  // Step 1: Diagnostic analysis if enabled
  let diagnostics: DiagnosticResult | undefined;
  if (enableDiagnostics) {
    diagnostics = diagnoseTokenization(text);

    if (!diagnostics.success) {
      console.warn(`[Robust Chunking] Primary tokenization failed: ${diagnostics.error?.type}`);

      // Decide on strategy based on failure type
      if (enableProgressiveProcessing && shouldUseProgressiveProcessing(diagnostics)) {
        const result = progressiveChunking(text, maxTokens, overlapTokens);
        result.diagnostics = diagnostics;
        result.warnings.push(`Progressive processing used due to ${diagnostics.error?.type}`);
        return result;
      } else {
        const result = intelligentFallbackChunking(text, maxTokens, overlapTokens);
        result.diagnostics = diagnostics;
        result.warnings.push(`Fallback used due to ${diagnostics.error?.type}`);
        return result;
      }
    }

    // Add warnings for performance issues
    if (diagnostics.performance.totalTime > 5000) {
      warnings.push(`Slow tokenization: ${diagnostics.performance.totalTime}ms`);
    }
    if (diagnostics.memoryUsage.delta > 50 * 1024 * 1024) {
      warnings.push(`High memory usage: ${Math.round(diagnostics.memoryUsage.delta / 1024 / 1024)}MB`);
    }
  }

  // Step 2: Primary tokenization path
  try {
    const result = primaryTokenizationPath(text, maxTokens, overlapTokens);
    result.diagnostics = diagnostics;
    result.warnings = warnings;

    // Step 3: Validation
    if (strictValidation) {
      const validatedResult = validateAndFilterChunks(result, maxTokens);
      if (validatedResult.warnings.length > 0) {
        warnings.push(...validatedResult.warnings);
      }
      validatedResult.warnings = warnings;
      return validatedResult;
    }

    return result;

  } catch (error) {
    console.error('[Robust Chunking] Primary path failed:', error);

    // Fallback to intelligent chunking
    const result = intelligentFallbackChunking(text, maxTokens, overlapTokens);
    result.diagnostics = diagnostics;
    result.warnings = [...warnings, `Primary path failed: ${error instanceof Error ? error.message : String(error)}`];
    return result;
  }
}

/**
 * Primary tokenization path - the ideal case when gpt-tokenizer works
 */
function primaryTokenizationPath(
  text: string,
  maxTokens: number,
  overlapTokens: number
): ChunkingResult {
  const startTime = Date.now();
  const monitor = memoryMonitor();

  try {
    // Tokenize the full text
    const tokens = encode(text);
    monitor.checkpoint('Full tokenization');

    console.log(`[Primary Path] Tokenized ${text.length} chars → ${tokens.length} tokens`);

    if (tokens.length === 0) {
      return {
        chunks: [],
        stats: getEmptyStats(),
        method: 'primary',
        warnings: ['No tokens generated from text']
      };
    }

    // Create chunks with proper overlap handling
    const chunks: TokenChunk[] = [];
    let chunkIndex = 0;
    let currentPosition = 0;

    while (currentPosition < tokens.length) {
      const startPosition = Math.max(0, currentPosition - (chunkIndex > 0 ? overlapTokens : 0));
      const endPosition = Math.min(tokens.length, currentPosition + maxTokens);

      const chunkTokens = tokens.slice(startPosition, endPosition);
      const chunkText = decode(chunkTokens);

      if (chunkText.trim().length > 0) {
        const actualTokenCount = chunkTokens.length;

        // Create chunk with metadata
        chunks.push({
          content: chunkText.trim(),
          index: chunkIndex,
          tokenCount: actualTokenCount,
          startToken: startPosition,
          endToken: endPosition,
          method: 'primary',
          confidence: 'high'
        });
        chunkIndex++;

        console.log(`[Primary Path] Chunk ${chunkIndex}: ${actualTokenCount} tokens, ${chunkText.length} chars`);
      }

      currentPosition = endPosition;

      if (currentPosition >= tokens.length) {
        break;
      }
    }

    const processingTime = Date.now() - startTime;
    const stats = calculateTokenStats(chunks, processingTime);

    monitor.checkpoint('Chunking complete');

    console.log(`[Primary Path] Success: ${chunks.length} chunks in ${processingTime}ms`);

    return {
      chunks,
      stats,
      method: 'primary',
      warnings: []
    };

  } catch (error) {
    console.error('[Primary Path] Failed:', error);
    throw error;
  }
}

/**
 * Progressive processing for very large texts
 */
function progressiveChunking(
  text: string,
  maxTokens: number,
  overlapTokens: number
): ChunkingResult {
  const startTime = Date.now();
  const warnings: string[] = [];

  console.log(`[Progressive Chunking] Processing large text (${text.length} chars)`);

  // Test to find the maximum workable size
  const progressiveTest = progressiveTokenizationTest(text);

  if (progressiveTest.maxSuccessfulLength === 0) {
    console.warn('[Progressive Chunking] No successful tokenization - falling back to linguistic method');
    return intelligentFallbackChunking(text, maxTokens, overlapTokens);
  }

  const chunks: TokenChunk[] = [];
  const segmentSize = Math.min(progressiveTest.maxSuccessfulLength, 100000); // 100KB segments
  let globalChunkIndex = 0;

  // Process text in segments
  for (let i = 0; i < text.length; i += segmentSize) {
    const segmentEnd = Math.min(i + segmentSize, text.length);
    const segment = text.slice(i, segmentEnd);

    try {
      const segmentResult = primaryTokenizationPath(segment, maxTokens, overlapTokens);

      // Adjust chunk indices and add to global collection
      segmentResult.chunks.forEach(chunk => {
        chunks.push({
          ...chunk,
          index: globalChunkIndex++,
          method: 'progressive',
          confidence: 'medium'
        });
      });

    } catch (error) {
      console.warn(`[Progressive Chunking] Segment ${i}-${segmentEnd} failed, using fallback`);
      const fallbackResult = intelligentFallbackChunking(segment, maxTokens, overlapTokens);

      fallbackResult.chunks.forEach(chunk => {
        chunks.push({
          ...chunk,
          index: globalChunkIndex++,
          method: 'progressive',
          confidence: 'low'
        });
      });

      warnings.push(`Segment ${i}-${segmentEnd} used fallback method`);
    }
  }

  const processingTime = Date.now() - startTime;
  const stats = calculateTokenStats(chunks, processingTime);

  console.log(`[Progressive Chunking] Complete: ${chunks.length} chunks in ${processingTime}ms`);

  return {
    chunks,
    stats,
    method: 'progressive',
    warnings
  };
}

/**
 * Intelligent linguistic fallback when tokenization fails
 */
function intelligentFallbackChunking(
  text: string,
  maxTokens: number,
  overlapTokens: number
): ChunkingResult {
  const startTime = Date.now();

  console.log(`[Intelligent Fallback] Using linguistic analysis for chunking`);

  // Enhanced text analysis for better estimation
  const analysis = analyzeLinguisticFeatures(text);
  console.log(`[Fallback] Text analysis:`, analysis);

  // Use more sophisticated estimation based on text characteristics
  let charsPerToken = estimateCharsPerToken(analysis);
  console.log(`[Fallback] Estimated ${charsPerToken} chars per token`);

  const maxChars = Math.floor(maxTokens * charsPerToken);
  const overlapChars = Math.floor(overlapTokens * charsPerToken);

  const chunks: TokenChunk[] = [];
  let chunkIndex = 0;
  let currentPosition = 0;

  while (currentPosition < text.length) {
    const startPosition = Math.max(0, currentPosition - (chunkIndex > 0 ? overlapChars : 0));
    const endPosition = Math.min(text.length, currentPosition + maxChars);

    let chunkEnd = findOptimalChunkBoundary(text, startPosition, endPosition);

    const chunkText = text.slice(startPosition, chunkEnd).trim();

    if (chunkText.length > 0) {
      // Estimate token count more accurately
      const estimatedTokens = estimateTokenCount(chunkText, analysis);

      chunks.push({
        content: chunkText,
        index: chunkIndex,
        tokenCount: estimatedTokens,
        startToken: startPosition,
        endToken: chunkEnd,
        method: 'fallback',
        confidence: 'medium'
      });
      chunkIndex++;

      console.log(`[Fallback] Chunk ${chunkIndex}: ~${estimatedTokens} tokens, ${chunkText.length} chars`);
    }

    currentPosition = chunkEnd;
  }

  const processingTime = Date.now() - startTime;
  const stats = calculateTokenStats(chunks, processingTime);

  console.log(`[Intelligent Fallback] Complete: ${chunks.length} chunks in ${processingTime}ms`);

  return {
    chunks,
    stats,
    method: 'fallback',
    warnings: ['Used intelligent linguistic fallback due to tokenization failure']
  };
}

/**
 * Advanced linguistic analysis for better token estimation
 */
function analyzeLinguisticFeatures(text: string) {
  const words = text.match(/\w+/g) || [];
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const punctuation = text.match(/[^\w\s]/g) || [];
  const numbers = text.match(/\d+/g) || [];
  const acronyms = text.match(/\b[A-Z]{2,}\b/g) || [];

  return {
    wordCount: words.length,
    sentenceCount: sentences.length,
    punctuationCount: punctuation.length,
    numberCount: numbers.length,
    acronymCount: acronyms.length,
    avgWordsPerSentence: sentences.length > 0 ? words.length / sentences.length : 0,
    avgCharsPerWord: words.length > 0 ? words.join('').length / words.length : 0,
    complexityScore: calculateComplexityScore(words, punctuation, acronyms)
  };
}

/**
 * Estimate chars per token based on text characteristics
 */
function estimateCharsPerToken(analysis: ReturnType<typeof analyzeLinguisticFeatures>): number {
  let baseRatio = 3.5; // Conservative base

  // Adjust based on text characteristics
  if (analysis.complexityScore > 0.7) baseRatio += 0.5; // Technical text
  if (analysis.acronymCount > analysis.wordCount * 0.1) baseRatio -= 0.3; // Lots of acronyms
  if (analysis.avgCharsPerWord > 7) baseRatio += 0.3; // Long words
  if (analysis.punctuationCount > analysis.wordCount * 0.2) baseRatio -= 0.2; // Heavy punctuation

  return Math.max(3.0, Math.min(5.0, baseRatio)); // Clamp between 3-5
}

/**
 * Calculate text complexity score
 */
function calculateComplexityScore(words: string[], punctuation: string[], acronyms: string[]): number {
  if (words.length === 0) return 0;

  const avgWordLength = words.reduce((sum, word) => sum + word.length, 0) / words.length;
  const punctuationRatio = punctuation.length / words.length;
  const acronymRatio = acronyms.length / words.length;

  // Normalize to 0-1 scale
  return Math.min(1, (avgWordLength / 10) + punctuationRatio + (acronymRatio * 2));
}

/**
 * Find optimal chunk boundary (sentence or paragraph break)
 */
function findOptimalChunkBoundary(text: string, start: number, maxEnd: number): number {
  if (maxEnd >= text.length) return text.length;

  // Look for sentence boundaries first
  const sentenceEnd = findLastSentenceBoundary(text, start, maxEnd);
  if (sentenceEnd > start + (maxEnd - start) * 0.7) { // At least 70% of target size
    return sentenceEnd;
  }

  // Fall back to word boundaries
  const wordEnd = findLastWordBoundary(text, start, maxEnd);
  if (wordEnd > start + (maxEnd - start) * 0.5) { // At least 50% of target size
    return wordEnd;
  }

  // Last resort: character boundary
  return maxEnd;
}

/**
 * Find last sentence boundary before maxEnd
 */
function findLastSentenceBoundary(text: string, start: number, maxEnd: number): number {
  const searchText = text.slice(start, maxEnd);
  const sentenceRegex = /[.!?]\s+/g;
  let lastMatch = -1;
  let match;

  while ((match = sentenceRegex.exec(searchText)) !== null) {
    lastMatch = start + match.index + match[0].length;
  }

  return lastMatch > start ? lastMatch : maxEnd;
}

/**
 * Find last word boundary before maxEnd
 */
function findLastWordBoundary(text: string, start: number, maxEnd: number): number {
  const searchText = text.slice(start, maxEnd);
  const lastSpace = searchText.lastIndexOf(' ');
  return lastSpace > 0 ? start + lastSpace : maxEnd;
}

/**
 * Estimate token count for a text chunk using linguistic analysis
 */
function estimateTokenCount(text: string, analysis: ReturnType<typeof analyzeLinguisticFeatures>): number {
  const charsPerToken = estimateCharsPerToken(analysis);
  return Math.ceil(text.length / charsPerToken);
}

/**
 * Validate and filter chunks to ensure they meet size requirements
 */
function validateAndFilterChunks(result: ChunkingResult, maxTokens: number): ChunkingResult {
  const warnings: string[] = [];
  const validChunks: TokenChunk[] = [];

  result.chunks.forEach((chunk, index) => {
    if (chunk.tokenCount > maxTokens + 25) { // Allow larger margin for overlap chunks
      warnings.push(`Chunk ${index} rejected: ${chunk.tokenCount} tokens exceeds limit (${maxTokens})`);
    } else if (chunk.content.trim().length === 0) {
      warnings.push(`Chunk ${index} rejected: empty content`);
    } else {
      validChunks.push(chunk);
    }
  });

  if (validChunks.length < result.chunks.length) {
    console.warn(`[Validation] Filtered out ${result.chunks.length - validChunks.length} invalid chunks`);
  }

  return {
    ...result,
    chunks: validChunks,
    stats: calculateTokenStats(validChunks, result.stats.processingTime),
    warnings: [...result.warnings, ...warnings]
  };
}

/**
 * Determine if progressive processing should be used based on diagnostic results
 */
function shouldUseProgressiveProcessing(diagnostics: DiagnosticResult): boolean {
  if (!diagnostics.error) return false;

  return diagnostics.error.type === 'MEMORY_ERROR' ||
         diagnostics.error.type === 'PERFORMANCE_ERROR' ||
         diagnostics.textLength > 500000; // 500KB text
}

/**
 * Calculate comprehensive statistics for chunks
 */
function calculateTokenStats(chunks: TokenChunk[], processingTime: number): TokenStats {
  if (chunks.length === 0) {
    return getEmptyStats();
  }

  const tokenCounts = chunks.map(c => c.tokenCount);
  const totalTokens = tokenCounts.reduce((a, b) => a + b, 0);
  const successCount = chunks.filter(c => c.confidence === 'high').length;

  return {
    totalChunks: chunks.length,
    avgTokenCount: Math.round(totalTokens / chunks.length),
    minTokenCount: Math.min(...tokenCounts),
    maxTokenCount: Math.max(...tokenCounts),
    totalTokens,
    successRate: chunks.length > 0 ? successCount / chunks.length : 0,
    processingTime
  };
}

/**
 * Get empty stats object
 */
function getEmptyStats(): TokenStats {
  return {
    totalChunks: 0,
    avgTokenCount: 0,
    minTokenCount: 0,
    maxTokenCount: 0,
    totalTokens: 0,
    successRate: 0,
    processingTime: 0
  };
}

/**
 * Validate chunks to ensure they meet quality standards
 */
export function validateChunks(chunks: TokenChunk[]): boolean {
  if (chunks.length === 0) {
    return false;
  }

  for (const chunk of chunks) {
    if (!chunk.content || chunk.content.trim().length === 0) {
      console.warn(`Empty chunk at index ${chunk.index}`);
      return false;
    }
    if (chunk.tokenCount <= 0) {
      console.warn(`Invalid token count for chunk ${chunk.index}`);
      return false;
    }
  }

  return true;
}

// Legacy compatibility function - renamed to avoid conflict
export function calculateTokenStatsLegacy(chunks: TokenChunk[]): Omit<TokenStats, 'successRate' | 'processingTime'> {
  if (chunks.length === 0) {
    return {
      totalChunks: 0,
      avgTokenCount: 0,
      minTokenCount: 0,
      maxTokenCount: 0,
      totalTokens: 0
    };
  }

  const tokenCounts = chunks.map(c => c.tokenCount);
  const totalTokens = tokenCounts.reduce((a, b) => a + b, 0);

  return {
    totalChunks: chunks.length,
    avgTokenCount: Math.round(totalTokens / chunks.length),
    minTokenCount: Math.min(...tokenCounts),
    maxTokenCount: Math.max(...tokenCounts),
    totalTokens
  };
}