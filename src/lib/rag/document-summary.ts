/**
 * Dokument-Zusammenfassung als reines Modul im App-Prozess.
 *
 * Portiert aus `supabase/functions/ragbox-document-summary/index.ts` (Karte 4/8,
 * `docs/specs/edge-functions-abbau.md` §4 D2 + D4, §5). Der Port ist
 * **verhaltensneutral**: Prompt-Text, Token-Budgets, JSON-Extraktion und die
 * Retry-Logik sind byte-gleich aus der Edge Function übernommen; getauscht ist
 * nur der Transport (HTTP-Selbstaufruf -> `src/lib/ai/provider.ts`).
 *
 * Vertrag, der bleiben MUSS: eine fehlschlagende Summary bricht den Upload nicht
 * ab. Jeder AI-Fehler (Timeout, 4xx/5xx, leere oder abgeschnittene Antwort,
 * kaputtes JSON) endet in der extractiven Zusammenfassung mit `fallback: true`
 * und `isStructured: false` — genau wie die Edge Function, die immer HTTP 200
 * mit Fallback zurückgab.
 *
 * Kein `next/server`-Import: das Modul ist ohne Next-Boot testbar.
 */

import { chatCompletion } from '@/lib/ai/provider';
import type { ParsedMetadata } from '@/types/metadata';

/**
 * System prompt for AI - produces structured JSON with metadata and summary
 * Byte-gleich zur Edge Function (Karte 4: Prompt-Änderung verboten).
 */
const SUMMARIZATION_PROMPT = `You are a document analysis assistant. Analyze documents and extract structured metadata and a concise summary.

Output ONLY valid JSON. Include fields ONLY when you find clear values in the document. OMIT fields entirely if not found or uncertain.

REQUIRED FIELDS (always include):
{
  "title": "extracted document title",
  "authors": ["LastName, F.", "LastName, F."],
  "summary": "REQUIRED: Dense 2-3 sentence summary capturing main findings and contributions - this field must always be present"
}

OPTIONAL FIELDS (include ONLY if found in document):
{
  "year": 2023,
  "journal": "journal or publication name",
  "doi": "DOI identifier (e.g., 10.1234/example)",
  "publisher": "publisher name",
  "volume": "volume number",
  "issue": "issue number",
  "pages": "page range (e.g., 123-145)",
  "abstract": "document abstract (if clearly labeled as abstract)",
  "isbn": "ISBN identifier",
  "issn": "ISSN identifier",
  "conferenceName": "conference name for conference papers",
  "language": "document language",
  "url": "URL if present in document",
  "doc_category": "One of: academic_paper, technical_report, cv_resume, presentation, manual, email_correspondence, educational_material, contract_legal, personal_finance, business_finance, blog_post, book, thesis, webpage, other",
  "tags": ["keyword1", "keyword2", "keyword3"]
}

CRITICAL RULES:
1. Output ONLY the JSON object - no text before or after, no markdown code blocks
2. OMIT fields entirely if not found (do NOT use null, empty strings, or guesses)
3. Authors format: "LastName, FirstInitial." (e.g., "Smith, J.", "Doe, M.")
4. Year must be a number (not a string)
5. Summary must be 2-3 sentences maximum (concise and dense)
6. Tags should be 3-8 relevant keywords extracted from content
7. Preserve technical terms exactly in summary
8. Look for metadata in document headers, footers, and first pages
9. If document has pre-existing metadata (look for "DOCUMENT METADATA:" section), prioritize that information
10. Optimize for retrieval: focus on searchable concepts in summary and tags
11. Only include fields you are confident about - when in doubt, omit the field
12. "summary" field must ALWAYS be present even if abstract exists - they are different fields`;

/** Minimum text length to attempt summarization (characters) */
const MIN_TEXT_LENGTH = 50;

/** Maximum text length to process (characters) - longer texts are truncated */
const MAX_TEXT_LENGTH = 50000;

/** Message returned when document content is too sparse for summarization */
const INCOMPLETE_EXTRACTION_NOTICE =
  'Content extraction was incomplete — the document could not be converted to readable text. Summary generation is not available for this document.';

/** Length of extractive fallback excerpt (characters) */
const FALLBACK_EXCERPT_LENGTH = 500;

/**
 * Timeout je AI-Versuch. Über der Edge Function (30 s), weil der App-Prozess den
 * Upload-Pfad nicht mehr mit einem 30-s-Abbruch beendet: ein langer Text bekommt
 * Budget, und wenn es nicht reicht, greift die extractive Zusammenfassung.
 */
const PROVIDER_TIMEOUT_MS = 60000;

/** Maximum tokens for summary generation (JSON format with expanded metadata + 2-3 sentence summary)
 *  Raised for reasoning models: they spend completion tokens on reasoning before emitting JSON. */
const MAX_TOKENS = 8000;

/** Number of AI attempts (1 initial + 1 retry with doubled budget on empty/truncated output) */
const SUMMARY_MAX_ATTEMPTS = 2;

/** Hard cap for the retry budget */
const MAX_RETRY_TOKENS = 16000;

/** Temperature for AI API (conservative for accuracy) */
const TEMPERATURE = 0.2;

/** Antwortform der alten Function — unverändert, weil der Aufrufer sie so liest. */
export interface DocumentSummaryResult {
  success: true;
  summary: string;
  metadata: Record<string, unknown> | null;
  isStructured: boolean;
  fallback: boolean;
  error?: string;
  tokenCount?: number;
}

export interface SummarizeDocumentOptions {
  /** Metadaten aus RIS/BibTeX (Zotero/Mendeley) — optional, wie in der Function. */
  metadata?: ParsedMetadata | null;
  metadataSource?: string | null;
  /** Eigener Abbruch (z. B. Request-Abbruch des Aufrufers). */
  signal?: AbortSignal;
}

function isEffectivelyEmpty(text: string): boolean {
  const stripped = text
    .replace(/\*\*==>.+?<==\*\*/g, '')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[.*?\]\(.*?\)/g, '')
    .replace(/[*_#|>\-]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const words = stripped.match(/[\w\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]{2,}/g) || [];
  return words.length < 10;
}

/**
 * Creates an extractive fallback summary from document text
 * Uses the first 500 characters, preserving word boundaries
 */
function createExtractiveFallback(
  fullText: string,
  errorReason: string
): { summary: string; fallback: boolean; error: string } {
  console.log('📝 Using extractive fallback:', errorReason);

  let extractedText = fullText.substring(0, FALLBACK_EXCERPT_LENGTH);

  const lastSpaceIndex = extractedText.lastIndexOf(' ');

  if (lastSpaceIndex > FALLBACK_EXCERPT_LENGTH * 0.8) {
    extractedText = extractedText.substring(0, lastSpaceIndex);
  }

  const summary =
    fullText.length > FALLBACK_EXCERPT_LENGTH
      ? extractedText.trim() + '...'
      : extractedText.trim();

  return {
    summary,
    fallback: true,
    error: errorReason,
  };
}

/**
 * Builds formatted metadata context for enriching the AI prompt
 */
function buildMetadataContext(metadata: ParsedMetadata): string {
  const lines: string[] = ['DOCUMENT METADATA:'];

  lines.push(`Title: ${metadata.title}`);

  if (metadata.authors.length > 0) {
    lines.push(`Authors: ${metadata.authors.join(', ')}`);
  }

  if (metadata.year !== null) {
    lines.push(`Year: ${metadata.year}`);
  }

  if (metadata.journal) {
    lines.push(`Journal: ${metadata.journal}`);
  }

  if (metadata.doi) {
    lines.push(`DOI: ${metadata.doi}`);
  }

  if (metadata.tags.length > 0) {
    lines.push(`Keywords: ${metadata.tags.join(', ')}`);
  }

  if (metadata.abstract) {
    lines.push(`Abstract: ${metadata.abstract}`);
  }

  lines.push('');
  lines.push('DOCUMENT CONTENT:');

  return lines.join('\n');
}

/**
 * Fallback-Antwort (immer `success: true`, wie die Edge Function: HTTP 200).
 * Im Log steht `summary fallback (fallback:true)`, damit der Fallback im
 * Upload-Pfad sichtbar ist, ohne wie ein Upload-Fehler zu klingen.
 */
function createFallbackResponse(message: string, fullText: string): DocumentSummaryResult {
  const fallbackResult = createExtractiveFallback(fullText, message);
  console.warn('⚠️ summary fallback (fallback:true, isStructured:false):', message);

  return {
    success: true,
    summary: fallbackResult.summary,
    metadata: null,
    isStructured: false,
    fallback: true,
    error: message,
    tokenCount: Math.ceil(fallbackResult.summary.length / 4),
  };
}

function isTruncatedFinishReason(finishReason: string | null): boolean {
  return finishReason === 'length' || finishReason === 'max_tokens';
}

/**
 * Fasst einen Dokumenttext zusammen und liefert Metadaten.
 *
 * Wirft bei AI-Fehlern nicht: die extractive Zusammenfassung mit `fallback: true`
 * ist der vertraglich vereinbarte Ausgang (Upload läuft weiter).
 */
export async function summarizeDocument(
  documentText: string,
  options: SummarizeDocumentOptions = {}
): Promise<DocumentSummaryResult> {
  const { metadata, metadataSource, signal } = options;

  try {
    // ========================================
    // STEP 1: Input Validation
    // ========================================

    if (!documentText || typeof documentText !== 'string') {
      return createFallbackResponse('documentText must be a non-empty string', '');
    }

    const trimmedText = documentText.trim();

    if (trimmedText.length === 0) {
      return createFallbackResponse('Document text cannot be empty', '');
    }

    if (trimmedText.length < MIN_TEXT_LENGTH) {
      console.log(
        `📝 Document too short (${trimmedText.length} < ${MIN_TEXT_LENGTH} chars), using as-is`
      );
      return {
        success: true,
        summary: trimmedText,
        metadata: null,
        isStructured: false,
        fallback: true,
        error: `Document too short for summarization (${trimmedText.length} < ${MIN_TEXT_LENGTH} characters)`,
      };
    }

    if (isEffectivelyEmpty(trimmedText)) {
      console.log('📝 Content appears empty or contains only image placeholders, skipping summarization');
      return {
        success: true,
        summary: INCOMPLETE_EXTRACTION_NOTICE,
        metadata: null,
        isStructured: false,
        fallback: true,
        error: 'Content extraction incomplete — insufficient text for summarization',
      };
    }

    // ========================================
    // STEP 2: Text Preprocessing
    // ========================================

    const processedText =
      documentText.length > MAX_TEXT_LENGTH
        ? documentText.substring(0, MAX_TEXT_LENGTH) + '...'
        : documentText;

    // ========================================
    // STEP 3: Metadata Context Enhancement
    // ========================================

    let userMessage = processedText;

    if (metadata && metadataSource) {
      const metadataContext = buildMetadataContext(metadata);
      userMessage = metadataContext + '\n\n' + processedText;

      console.log('📄 Summarize request (with metadata):', {
        text_length: documentText.length,
        processed_length: processedText.length,
        metadata_source: metadataSource,
        has_abstract: !!metadata.abstract,
        authors_count: metadata.authors.length,
        max_tokens: MAX_TOKENS,
      });
    } else {
      console.log('📄 Summarize request (no metadata):', {
        text_length: documentText.length,
        processed_length: processedText.length,
        max_tokens: MAX_TOKENS,
      });
    }

    // ========================================
    // STEP 4: API Call (with one retry on empty/truncated output)
    // ========================================

    let rawResponse = '';
    let finishReason: string | null = null;
    let completionTokens: number | null = null;

    for (let attempt = 1; attempt <= SUMMARY_MAX_ATTEMPTS; attempt++) {
      const maxTokens =
        attempt === 1 ? MAX_TOKENS : Math.min(MAX_TOKENS * 2, MAX_RETRY_TOKENS);

      console.log(
        `🤖 Calling AI API attempt ${attempt}/${SUMMARY_MAX_ATTEMPTS} with max_tokens=${maxTokens}...`
      );

      let completion;
      try {
        // attempts: 1 — der Retry dieser Stufe ist der Token-Retry unten, nicht ein
        // Transport-Retry; ein Timeout wird nicht wiederholt (würde nur verdoppeln).
        completion = await chatCompletion({
          systemPrompt: SUMMARIZATION_PROMPT,
          userMessage,
          maxTokens,
          temperature: TEMPERATURE,
          attempts: 1,
          timeoutMs: PROVIDER_TIMEOUT_MS,
          label: 'document-summary',
          signal,
        });
      } catch (error: any) {
        if (signal?.aborted) throw error;
        console.error('❌ AI call failed:', error?.message || error);
        return createFallbackResponse(error?.message || 'Network error', documentText);
      }

      finishReason = completion.finishReason;
      rawResponse = (completion.text || '').trim();
      completionTokens = completion.usage?.completion_tokens ?? null;

      console.log('📥 AI response received', {
        attempt,
        max_tokens: maxTokens,
        finish_reason: finishReason,
        completion_tokens: completionTokens,
        has_text: rawResponse.length > 0,
        text_length: rawResponse.length,
      });

      if (rawResponse && !isTruncatedFinishReason(finishReason)) {
        break;
      }

      if (attempt < SUMMARY_MAX_ATTEMPTS) {
        console.warn(
          '⚠️ AI response empty or truncated, retrying with doubled token budget',
          {
            attempt,
            finish_reason: finishReason,
            retry_max_tokens: Math.min(MAX_TOKENS * 2, MAX_RETRY_TOKENS),
          }
        );
      }
    }

    if (!rawResponse) {
      console.error('❌ No text content in AI response', { finish_reason: finishReason });
      return createFallbackResponse('Missing text content in AI response', documentText);
    }

    // ========================================
    // STEP 5: Parse JSON Response (Multi-Layer Extraction)
    // ========================================

    let parsedMetadata: any = null;
    let summaryText = '';
    let isStructured = false;
    let extractionStrategy = 'none';

    let jsonString: string | null = null;

    // Strategy 1: Strict regex (backwards compatible)
    const strictMatch = rawResponse.trim().match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/);
    if (strictMatch) {
      jsonString = strictMatch[1].trim();
      extractionStrategy = 'strict_regex';
      console.log('🔧 Strategy 1: Stripped markdown code fences (strict regex)');
    }

    // Strategy 2: Loose code fence extraction (handles malformed fences)
    if (!jsonString && rawResponse.includes('```')) {
      const firstFence = rawResponse.indexOf('```');
      const lastFence = rawResponse.lastIndexOf('```');
      if (firstFence !== lastFence && lastFence > firstFence) {
        let content = rawResponse.substring(firstFence + 3, lastFence).trim();
        content = content.replace(/^json\s*\n?/i, '').trim();
        jsonString = content;
        extractionStrategy = 'loose_extraction';
        console.log('🔧 Strategy 2: Loose code fence extraction (partial fences)');
      }
    }

    // Strategy 3: Direct parse (AI might skip code fences)
    if (!jsonString) {
      jsonString = rawResponse.trim();
      extractionStrategy = 'direct_parse';
      console.log('🔧 Strategy 3: Direct parse attempt (no code fences)');
    }

    try {
      parsedMetadata = JSON.parse(jsonString);
      isStructured = true;
      console.log(`✅ Successfully parsed JSON metadata (${extractionStrategy})`);
      console.log('🔍 Parsed JSON keys:', Object.keys(parsedMetadata));

      if (parsedMetadata.summary && typeof parsedMetadata.summary === 'string') {
        summaryText = parsedMetadata.summary.trim();
      } else if (parsedMetadata.abstract && typeof parsedMetadata.abstract === 'string') {
        summaryText = parsedMetadata.abstract.trim();
        console.log('ℹ️ Using abstract as summary (summary field missing)');
      } else {
        console.warn(`⚠️ JSON parsed but no summary or abstract field (${extractionStrategy})`);
        summaryText = '';
      }
    } catch (parseError) {
      console.warn(`⚠️ JSON parse failed (${extractionStrategy}):`, parseError);
      parsedMetadata = null;
      summaryText = '';
    }

    // Safety Check: Detect if summary is accidentally a JSON object
    if (summaryText && (summaryText.startsWith('{') || summaryText.startsWith('['))) {
      console.error('❌ Safety check failed: Summary appears to be JSON object, forcing extractive fallback');
      summaryText = '';
      parsedMetadata = null;
    }

    // Final Fallback: Use extractive summary if all strategies failed
    if (!summaryText) {
      console.warn('🔄 All extraction strategies failed, using extractive fallback');
      const fallbackResult = createExtractiveFallback(
        documentText,
        'JSON extraction failed or summary field missing'
      );
      summaryText = fallbackResult.summary;
      isStructured = false;
      console.warn('⚠️ summary fallback (fallback:true, isStructured:false): extraction failed');
    }

    const tokenCount =
      completionTokens ?? Math.ceil(rawResponse.length / 4);

    // ========================================
    // STEP 6: Success Response
    // ========================================

    console.log('✅ Summary generated:', {
      summary_length: summaryText.length,
      token_count: tokenCount,
      fallback: false,
      structured: isStructured,
    });

    return {
      success: true,
      summary: summaryText,
      metadata: parsedMetadata,
      isStructured,
      fallback: false,
      tokenCount,
    };
  } catch (error: any) {
    // Global Error Handling: der Upload darf an einer Summary nicht scheitern.
    console.error('❌ Unexpected error in summarization module:', {
      error: error?.message || 'Unknown error',
    });

    const fallbackResult = createExtractiveFallback(
      'Error occurred',
      error?.message || 'Unknown error'
    );

    console.warn('⚠️ summary fallback (fallback:true, isStructured:false): unexpected error');

    return {
      success: true,
      summary: fallbackResult.summary,
      metadata: null,
      isStructured: false,
      fallback: true,
      error: error?.message || 'Unknown error',
    };
  }
}
