import pdf from 'pdf-parse-debugging-disabled';

// Dynamic import for pdfjs-dist to handle ESM module
let pdfjsLib: any = null;

export interface PDFExtractionResult {
  text: string;
  parser: 'pdf-parse' | 'pdfjs-dist' | 'failed';
  quality: 'high' | 'medium' | 'low';
  warnings: string[];
  stats: {
    garbledRatio: number;
    totalCharacters: number;
    specialCharRatio: number;
    readableWords: number;
  };
}

export interface PDFExtractionOptions {
  maxRetries?: number;
  qualityThreshold?: number;
  verbose?: boolean;
}

/**
 * Detects garbled or corrupted text patterns in extracted content
 */
function detectGarbledText(text: string): {
  isGarbled: boolean;
  garbledRatio: number;
  specialCharRatio: number;
  readableWords: number;
} {
  if (!text || text.length === 0) {
    return {
      isGarbled: true,
      garbledRatio: 1,
      specialCharRatio: 0,
      readableWords: 0
    };
  }

  // Count special characters and patterns that indicate garbled text
  const specialChars = text.match(/[^\w\s.,!?;:'"()-]/g) || [];
  const consecutiveSpecial = text.match(/[^\w\s]{3,}/g) || [];
  const words = text.match(/\b[a-zA-Z]{2,}\b/g) || [];

  // Calculate ratios
  const specialCharRatio = specialChars.length / text.length;
  const consecutiveSpecialRatio = consecutiveSpecial.join('').length / text.length;
  const wordRatio = words.length / (text.split(/\s+/).length || 1);

  // Detect common garbled patterns
  const garbledPatterns = [
    /[&#*]{2,}/g,  // Multiple special chars together
    /[\u0000-\u001F\u007F-\u009F]/g,  // Control characters
    /(.)\1{5,}/g,  // Same character repeated 5+ times
  ];

  let garbledMatches = 0;
  for (const pattern of garbledPatterns) {
    const matches = text.match(pattern) || [];
    garbledMatches += matches.join('').length;
  }

  const garbledRatio = garbledMatches / text.length;

  // Text is considered garbled if:
  // - More than 30% special characters
  // - More than 20% consecutive special characters
  // - Less than 30% recognizable words
  // - More than 15% matched garbled patterns
  const isGarbled =
    specialCharRatio > 0.3 ||
    consecutiveSpecialRatio > 0.2 ||
    wordRatio < 0.3 ||
    garbledRatio > 0.15;

  return {
    isGarbled,
    garbledRatio,
    specialCharRatio,
    readableWords: words.length
  };
}

/**
 * Clean and normalize extracted text
 */
function cleanExtractedText(text: string): string {
  return text
    // Remove null bytes and control characters except newlines and tabs
    .replace(/\x00/g, '')
    .replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
    // Fix common encoding issues
    .replace(/â€™/g, "'")
    .replace(/â€"/g, "—")
    .replace(/â€"/g, "–")
    .replace(/â€œ/g, '"')
    .replace(/â€/g, '"')
    .replace(/Ã©/g, 'é')
    .replace(/Ã¨/g, 'è')
    .replace(/Ã¢/g, 'â')
    .replace(/Ã®/g, 'î')
    // Fix ligatures
    .replace(/ﬁ/g, 'fi')
    .replace(/ﬂ/g, 'fl')
    .replace(/ﬀ/g, 'ff')
    .replace(/ﬃ/g, 'ffi')
    .replace(/ﬄ/g, 'ffl')
    // Normalize quotes and apostrophes
    .replace(/['']/g, "'")
    .replace(/[""]/g, '"')
    // Remove excessive whitespace while preserving paragraph breaks
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    // Clean up spacing around punctuation
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/([,.!?;:])\s+/g, '$1 ')
    .trim();
}

/**
 * Extract text using pdf-parse (fast, primary parser)
 */
async function extractWithPdfParse(buffer: Buffer): Promise<string> {
  try {
    console.log('[pdf-parse] Attempting extraction...');
    const data = await pdf(buffer);
    const text = data.text || '';
    console.log(`[pdf-parse] Extracted ${text.length} characters`);
    return text;
  } catch (error) {
    console.error('[pdf-parse] Extraction failed:', error);
    throw error;
  }
}

/**
 * Initialize pdfjs-dist library (lazy loading)
 * Uses legacy build for Node.js compatibility (fixes DOMMatrix error)
 */
async function initPdfJs() {
  if (!pdfjsLib) {
    try {
      // Use legacy build for Node.js environments (no DOMMatrix dependency)
      if (typeof window === 'undefined') {
        pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
      } else {
        // Browser environment uses standard build
        pdfjsLib = await import('pdfjs-dist');
      }
    } catch (error) {
      console.warn('[pdfjs-dist] Failed to load legacy build, falling back to standard:', error);
      // Fall back to standard import
      pdfjsLib = await import('pdfjs-dist');
    }
  }
  return pdfjsLib;
}

/**
 * Extract text using pdfjs-dist (better font handling, fallback parser)
 */
async function extractWithPdfJs(buffer: Buffer): Promise<string> {
  try {
    console.log('[pdfjs-dist] Attempting extraction...');

    // Initialize pdfjs-dist
    const pdfjs = await initPdfJs();

    // Convert buffer to Uint8Array for pdfjs
    const uint8Array = new Uint8Array(buffer);

    // Load the PDF document
    const loadingTask = pdfjs.getDocument({
      data: uint8Array,
      useSystemFonts: true,
      // Disable workers for server-side compatibility
      disableWorker: true,
      // Increase string length limits for better extraction
      maxImageSize: -1,
      disableFontFace: false,
      // Node.js compatibility settings (prevent DOMMatrix errors)
      isEvalSupported: false,
      standardFontDataUrl: null,
    });

    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;
    console.log(`[pdfjs-dist] Processing ${numPages} pages...`);

    let fullText = '';

    // Extract text from each page
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();

      // Reconstruct text with proper spacing
      let pageText = '';
      let lastY: number | null = null;

      for (const item of textContent.items) {
        if ('str' in item && item.str) {
          // Add line break if Y position changed significantly
          if (lastY !== null && item.transform && Math.abs(item.transform[5] - lastY) > 5) {
            pageText += '\n';
          }

          pageText += item.str;

          // Add space if item has trailing space
          if ('hasEOL' in item && item.hasEOL) {
            pageText += '\n';
          } else if (item.str && !item.str.endsWith(' ')) {
            pageText += ' ';
          }

          if (item.transform) {
            lastY = item.transform[5];
          }
        }
      }

      fullText += pageText + '\n\n';
    }

    console.log(`[pdfjs-dist] Extracted ${fullText.length} characters`);
    return fullText;
  } catch (error) {
    console.error('[pdfjs-dist] Extraction failed:', error);
    throw error;
  }
}

/**
 * Main PDF extraction function with multi-parser approach
 */
export async function extractTextFromPDF(
  buffer: Buffer,
  options: PDFExtractionOptions = {}
): Promise<PDFExtractionResult> {
  const {
    maxRetries = 2,
    qualityThreshold = 0.7,
    verbose = true
  } = options;

  const warnings: string[] = [];
  let extractedText = '';
  let parser: PDFExtractionResult['parser'] = 'failed';
  let quality: PDFExtractionResult['quality'] = 'low';

  // Try primary parser (pdf-parse)
  try {
    extractedText = await extractWithPdfParse(buffer);
    parser = 'pdf-parse';

    // Check text quality
    const qualityCheck = detectGarbledText(extractedText);

    if (!qualityCheck.isGarbled) {
      // High quality extraction
      extractedText = cleanExtractedText(extractedText);
      quality = 'high';

      if (verbose) {
        console.log('[PDF Extraction] Success with pdf-parse (high quality)');
      }
    } else {
      // Text seems garbled, try fallback parser
      warnings.push(`Text appears garbled (ratio: ${(qualityCheck.garbledRatio * 100).toFixed(1)}%)`);

      if (verbose) {
        console.log('[PDF Extraction] pdf-parse produced garbled text, trying pdfjs-dist...');
      }

      // Try fallback parser (pdfjs-dist)
      try {
        const pdfjsText = await extractWithPdfJs(buffer);
        const pdfjsQuality = detectGarbledText(pdfjsText);

        // Compare quality between parsers
        if (pdfjsQuality.garbledRatio < qualityCheck.garbledRatio) {
          extractedText = pdfjsText;
          parser = 'pdfjs-dist';

          if (!pdfjsQuality.isGarbled) {
            quality = 'high';
            warnings.push('Successfully recovered with pdfjs-dist');
          } else {
            quality = 'medium';
            warnings.push('Partial recovery with pdfjs-dist');
          }
        } else {
          // pdf-parse was better, keep it
          quality = 'medium';
          warnings.push('Both parsers produced suboptimal results');
        }
      } catch (pdfjsError) {
        console.error('[PDF Extraction] pdfjs-dist fallback failed:', pdfjsError);
        warnings.push('Fallback parser failed');
        quality = 'low';
      }
    }
  } catch (primaryError) {
    console.error('[PDF Extraction] Primary parser failed:', primaryError);
    warnings.push('Primary parser failed');

    // Try fallback parser directly
    try {
      extractedText = await extractWithPdfJs(buffer);
      parser = 'pdfjs-dist';

      const qualityCheck = detectGarbledText(extractedText);
      if (!qualityCheck.isGarbled) {
        quality = 'high';
      } else {
        quality = 'medium';
        warnings.push('Text quality issues detected');
      }
    } catch (fallbackError) {
      console.error('[PDF Extraction] All parsers failed:', fallbackError);
      warnings.push('All extraction methods failed');
      parser = 'failed';
    }
  }

  // Clean the text regardless of parser
  if (extractedText) {
    extractedText = cleanExtractedText(extractedText);
  }

  // Final quality assessment
  const finalQuality = detectGarbledText(extractedText);

  // Add warnings based on final quality
  if (finalQuality.specialCharRatio > 0.2) {
    warnings.push(`High special character ratio: ${(finalQuality.specialCharRatio * 100).toFixed(1)}%`);
  }

  if (finalQuality.readableWords < 50) {
    warnings.push(`Low readable word count: ${finalQuality.readableWords}`);
  }

  // If text is completely unreadable, suggest OCR
  if (quality === 'low' && finalQuality.isGarbled) {
    warnings.push('PDF may be scanned or copy-protected. OCR processing may be required.');
  }

  return {
    text: extractedText,
    parser,
    quality,
    warnings,
    stats: {
      garbledRatio: finalQuality.garbledRatio,
      totalCharacters: extractedText.length,
      specialCharRatio: finalQuality.specialCharRatio,
      readableWords: finalQuality.readableWords
    }
  };
}

/**
 * Validate if extracted text meets minimum quality standards
 */
export function validateTextQuality(result: PDFExtractionResult, minQuality: 'high' | 'medium' | 'low' = 'medium'): boolean {
  const qualityLevels = { high: 3, medium: 2, low: 1 };
  const resultLevel = qualityLevels[result.quality];
  const minLevel = qualityLevels[minQuality];

  return resultLevel >= minLevel && result.text.length > 0;
}