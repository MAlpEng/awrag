// Tokenization Diagnostics and Monitoring Utilities
import { encode, decode } from 'gpt-tokenizer';

export interface DiagnosticResult {
  success: boolean;
  textLength: number;
  tokenCount?: number;
  memoryUsage: {
    before: number;
    after: number;
    delta: number;
  };
  performance: {
    encodeTime: number;
    decodeTime: number;
    totalTime: number;
  };
  textAnalysis: {
    wordCount: number;
    lineCount: number;
    hasSpecialChars: boolean;
    avgCharsPerWord: number;
    estimatedTokens: number;
  };
  error?: {
    type: string;
    message: string;
    stack?: string;
  };
}

export interface TokenizationError extends Error {
  type: 'MEMORY_ERROR' | 'ENCODING_ERROR' | 'PERFORMANCE_ERROR' | 'UNKNOWN_ERROR';
  textLength: number;
  memoryUsage?: number;
}

/**
 * Comprehensive diagnostic for tokenization to understand failure modes
 */
export function diagnoseTokenization(text: string): DiagnosticResult {
  const startTime = Date.now();
  const memBefore = process.memoryUsage().heapUsed;

  // Text analysis
  const textAnalysis = analyzeText(text);

  const result: DiagnosticResult = {
    success: false,
    textLength: text.length,
    memoryUsage: {
      before: memBefore,
      after: memBefore,
      delta: 0
    },
    performance: {
      encodeTime: 0,
      decodeTime: 0,
      totalTime: 0
    },
    textAnalysis
  };

  try {
    // Test encoding with timing
    const encodeStart = Date.now();
    const tokens = encode(text);
    const encodeTime = Date.now() - encodeStart;

    // Test decoding with timing
    const decodeStart = Date.now();
    const decoded = decode(tokens);
    const decodeTime = Date.now() - decodeStart;

    const memAfter = process.memoryUsage().heapUsed;
    const totalTime = Date.now() - startTime;

    result.success = true;
    result.tokenCount = tokens.length;
    result.memoryUsage = {
      before: memBefore,
      after: memAfter,
      delta: memAfter - memBefore
    };
    result.performance = {
      encodeTime,
      decodeTime,
      totalTime
    };

    // Log diagnostic info
    console.log(`[Tokenization Diagnostic] SUCCESS`);
    console.log(`  Text: ${text.length} chars → ${tokens.length} tokens`);
    console.log(`  Ratio: ${(text.length / tokens.length).toFixed(2)} chars/token`);
    console.log(`  Memory: ${Math.round(result.memoryUsage.delta / 1024 / 1024 * 100) / 100} MB`);
    console.log(`  Performance: ${totalTime}ms (encode: ${encodeTime}ms, decode: ${decodeTime}ms)`);

    // Warn about potential issues
    if (result.memoryUsage.delta > 50 * 1024 * 1024) { // 50MB
      console.warn(`  ⚠️ High memory usage: ${Math.round(result.memoryUsage.delta / 1024 / 1024)} MB`);
    }
    if (totalTime > 5000) { // 5 seconds
      console.warn(`  ⚠️ Slow performance: ${totalTime}ms`);
    }

    return result;

  } catch (error) {
    const memAfter = process.memoryUsage().heapUsed;
    const totalTime = Date.now() - startTime;

    result.memoryUsage = {
      before: memBefore,
      after: memAfter,
      delta: memAfter - memBefore
    };
    result.performance.totalTime = totalTime;

    // Classify error type
    const errorType = classifyTokenizationError(error, text.length, result.memoryUsage.delta);

    result.error = {
      type: errorType,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    };

    // Log diagnostic failure
    console.error(`[Tokenization Diagnostic] FAILED`);
    console.error(`  Error Type: ${errorType}`);
    console.error(`  Text Length: ${text.length} chars`);
    console.error(`  Memory Delta: ${Math.round(result.memoryUsage.delta / 1024 / 1024 * 100) / 100} MB`);
    console.error(`  Time: ${totalTime}ms`);
    console.error(`  Message: ${result.error.message}`);

    return result;
  }
}

/**
 * Analyze text characteristics to understand tokenization challenges
 */
function analyzeText(text: string) {
  const words = text.split(/\s+/).filter(word => word.length > 0);
  const lines = text.split('\n');

  // Check for special characters that might cause issues
  const hasSpecialChars = /[^\x00-\x7F]/.test(text) || // Non-ASCII
                          /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F700}-\u{1F77F}]|[\u{1F780}-\u{1F7FF}]|[\u{1F800}-\u{1F8FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u.test(text); // Emojis

  const avgCharsPerWord = words.length > 0 ? text.length / words.length : 0;

  // Estimate tokens using multiple methods
  const estimatedTokens = Math.round(
    (words.length * 1.3) + // Words + extra for punctuation
    (text.length / 4.5)    // Character-based estimate
  ) / 2;

  return {
    wordCount: words.length,
    lineCount: lines.length,
    hasSpecialChars,
    avgCharsPerWord: Math.round(avgCharsPerWord * 100) / 100,
    estimatedTokens
  };
}

/**
 * Classify the type of tokenization error to help with debugging
 */
function classifyTokenizationError(error: unknown, textLength: number, memoryDelta: number): string {
  const errorMessage = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  if (errorMessage.includes('memory') || errorMessage.includes('heap') || memoryDelta > 100 * 1024 * 1024) {
    return 'MEMORY_ERROR';
  }

  if (errorMessage.includes('encoding') || errorMessage.includes('utf') || errorMessage.includes('char')) {
    return 'ENCODING_ERROR';
  }

  if (textLength > 1000000) { // 1MB of text
    return 'PERFORMANCE_ERROR';
  }

  return 'UNKNOWN_ERROR';
}

/**
 * Test tokenization with progressively larger text samples
 */
export function progressiveTokenizationTest(text: string): {
  maxSuccessfulLength: number;
  failurePoint?: number;
  results: DiagnosticResult[];
} {
  const results: DiagnosticResult[] = [];
  const testSizes = [1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000];
  let maxSuccessfulLength = 0;
  let failurePoint: number | undefined;

  console.log(`[Progressive Test] Testing tokenization with increasing text sizes...`);

  for (const size of testSizes) {
    if (size > text.length) break;

    const testText = text.substring(0, size);
    const result = diagnoseTokenization(testText);
    results.push(result);

    if (result.success) {
      maxSuccessfulLength = size;
    } else {
      failurePoint = size;
      console.log(`[Progressive Test] Failure at ${size} characters`);
      break;
    }
  }

  console.log(`[Progressive Test] Max successful: ${maxSuccessfulLength} chars`);
  if (failurePoint) {
    console.log(`[Progressive Test] Failed at: ${failurePoint} chars`);
  }

  return {
    maxSuccessfulLength,
    failurePoint,
    results
  };
}

/**
 * Monitor memory usage during tokenization process
 */
export function memoryMonitor() {
  const initial = process.memoryUsage();

  return {
    checkpoint: (label: string) => {
      const current = process.memoryUsage();
      const delta = {
        heapUsed: current.heapUsed - initial.heapUsed,
        heapTotal: current.heapTotal - initial.heapTotal,
        external: current.external - initial.external
      };

      console.log(`[Memory] ${label}: +${Math.round(delta.heapUsed / 1024 / 1024 * 100) / 100}MB heap`);
      return delta;
    },

    final: () => {
      const final = process.memoryUsage();
      return {
        initial,
        final,
        delta: {
          heapUsed: final.heapUsed - initial.heapUsed,
          heapTotal: final.heapTotal - initial.heapTotal,
          external: final.external - initial.external
        }
      };
    }
  };
}