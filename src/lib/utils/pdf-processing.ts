/**
 * PDF Processing Utilities for RAGBox
 * Shared functions for extracting text, chunking, and generating embeddings
 * Used by both manual uploads and Zotero imports
 */

import { extractTextFromPDF, validateTextQuality } from '@/lib/utils/pdf-extraction';
import { chunkTextByTokens } from '@/lib/utils/token-chunking';
import { generateEmbeddings as generateEmbeddingsFromService } from '@/lib/embedding/client';
import { EMBEDDING_MODEL } from '@/lib/config';
import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import { chunkMarkdownByHeaders } from '@/lib/utils/markdown-chunking';
import fs from 'fs';


export interface PDFProcessingResult {
  extractedText: string;
  chunks: Array<{ content: string; index: number; metadata?: { sectionHeader?: string } }>;
  stats: {
    avgTokenCount: number;
    totalTokens: number;
    totalChunks: number;
    minTokenCount: number;
    maxTokenCount: number;
    successRate: number;
    processingTime: number;
  };
  extraction: {
    parser: string;
    quality: string;
    warnings?: string[];
  };
  chunking: {
    method: string;
    warnings?: string[];
  };
}

/**
 * Simple retry helper for batch operations
 * Only retries HTTP 429 rate limit errors with exponential backoff
 */
async function retryBatch<T>(
  operation: () => Promise<T>,
  batchNum: number,
  maxRetries = 3
): Promise<T> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error: any) {
      // Only retry rate limit errors
      const isRateLimit = error?.statusCode === 429 ||
                          error?.status === 429 ||
                          error?.message?.includes('TooManyRequestsError');

      if (!isRateLimit || attempt === maxRetries - 1) {
        throw error; // Don't retry non-retryable errors or final attempt
      }

      // Simple exponential backoff: 2s, 4s, 8s
      const delayMs = Math.pow(2, attempt + 1) * 1000;
      console.warn(`⏳ Batch ${batchNum} rate limited, retry in ${delayMs}ms (${attempt + 1}/${maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('Unreachable');
}

// ============================================================================
// EXTRACTION-ONLY FUNCTIONS (Separation of Concerns)
// ============================================================================

/**
 * Extract text from PDF file ONLY (no chunking)
 * Returns raw extracted text for use in summary generation or chunking
 * Uses a sidecar service for PDF conversion with fallback to local extraction
 */
export async function extractTextFromPDFOnly(buffer: Buffer): Promise<string> {
  // Get the PDF converter URL from environment variable with fallback
  const pdfConverterUrl = process.env.PDF_CONVERTER_URL || 'http://127.0.0.1:8001';
  
  try {
    // Create FormData with the PDF buffer
    const formData = new FormData();
    const blob = new Blob([buffer], { type: 'application/pdf' });
    formData.append('file', blob, 'document.pdf');
    
    // Send request to the sidecar service
    const response = await fetch(`${pdfConverterUrl}/convert`, {
      method: 'POST',
      body: formData,
    });
    
    if (response.ok) {
      const data = await response.json();
      if (data.markdown) {
        console.log('Successfully extracted PDF text using sidecar service');
        return data.markdown;
      }
    }
    
    console.warn(`Sidecar PDF conversion failed or returned no markdown: ${response.status} ${response.statusText}`);
  } catch (error) {
    console.warn('Sidecar PDF conversion failed, falling back to local extraction:', error);
  }
  
  // Fallback to existing local PDF extraction
  console.log('Using fallback local PDF extraction');
  const result = await extractTextFromPDF(buffer, {
    verbose: true,
    qualityThreshold: 0.7
  });

  if (result.parser === 'failed' || !result.text.trim()) {
    throw new Error('Failed to extract text from PDF. The file may be corrupted, scanned, or copy-protected.');
  }

  if (!validateTextQuality(result, 'low')) {
    throw new Error('PDF text quality too low to process. The PDF may require OCR processing.');
  }

  return result.text;
}

/**
 * Extract text from DOCX file ONLY (no chunking)
 * Returns raw extracted text for use in summary generation or chunking
 */
export async function extractTextFromDOCXOnly(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });

  if (!result.value?.trim()) {
    throw new Error('DOCX file appears to be empty or could not be processed.');
  }

  return result.value.trim();
}

/**
 * Extract text from plain text file ONLY (no chunking)
 * Returns raw extracted text for use in summary generation or chunking
 */
export async function extractTextFromTextOnly(buffer: Buffer): Promise<string> {
  const text = buffer.toString('utf-8').trim();

  if (!text) {
    throw new Error('Text file is empty or contains no valid UTF-8 text.');
  }

  return text;
}

/**
 * Extract text from Excel/CSV file ONLY (no chunking)
 * Converts to markdown table format and returns as text
 */
export async function extractTextFromExcelOnly(
  buffer: Buffer,
  filename: string
): Promise<string> {
  const fileExtension = filename.split('.').pop()?.toLowerCase() || '';
  const isCSV = fileExtension === 'csv';

  try {
    const workbook = new ExcelJS.Workbook();

    if (isCSV) {
      await workbook.csv.read(buffer, { encoding: 'utf-8' });
    } else {
      await workbook.xlsx.load(buffer);
    }

    if (workbook.worksheets.length === 0) {
      throw new Error('Excel file contains no worksheets');
    }

    let extractedText = '';

    workbook.worksheets.forEach((worksheet, sheetIndex) => {
      if (!worksheet || worksheet.rowCount === 0) {
        return;
      }

      const sheetName = worksheet.name || `Sheet ${sheetIndex + 1}`;
      extractedText += `## ${sheetName}\n\n`;

      const rows: any[][] = [];
      worksheet.eachRow((row, rowNumber) => {
        const rowData = row.values as any[];
        const cleanRow = rowData.slice(1).map(cell => {
          if (cell === null || cell === undefined) return '';
          if (typeof cell === 'object' && 'text' in cell) return String(cell.text);
          return String(cell);
        });
        rows.push(cleanRow);
      });

      if (rows.length === 0) {
        extractedText += '_Empty sheet_\n\n';
        return;
      }

      const maxCols = Math.max(...rows.map(r => r.length));
      const headers = rows[0].map((h, i) => h || `Column ${i + 1}`);

      extractedText += '| ' + headers.join(' | ') + ' |\n';
      extractedText += '|' + headers.map(() => '---').join('|') + '|\n';

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const paddedRow = [...row];
        while (paddedRow.length < maxCols) paddedRow.push('');
        extractedText += '| ' + paddedRow.join(' | ') + ' |\n';
      }

      extractedText += '\n';
    });

    if (!extractedText.trim()) {
      throw new Error('Excel file contains no data to extract');
    }

    return extractedText.trim();

  } catch (error) {
    console.error('Excel extraction error:', error);
    throw new Error(
      error instanceof Error
        ? error.message
        : 'Failed to extract text from Excel file'
    );
  }
}

// ============================================================================
// COMBINED PROCESSING FUNCTIONS (Extraction + Chunking)
// ============================================================================

/**
 * Process PDF buffer to extract text and create chunks
 * Returns structured data without side effects (no HTTP responses)
 */
export async function processPDFToChunks(pdfBuffer: Buffer): Promise<PDFProcessingResult> {
  // Extract text from PDF using sidecar service with fallback
  console.log('Starting PDF text extraction...');
  const startTime = Date.now

  const cleanedText = await extractTextFromPDFOnly(pdfBuffer);
  console.log('Text extraction successful, final length:', cleanedText.length);

  // Use markdown-aware chunking for PDFs since we have structured content
  console.log('Chunking PDF text using markdown-aware chunking (2000 char max, preserves section structure)...');
  
  // First check if the extracted text is already in markdown format (from sidecar)
  // If it has markdown headers, use markdown chunking, otherwise fall back to token chunking
  const hasMarkdownHeaders = /#{2,}\s+/.test(cleanedText);
  
  let chunks: Array<{ content: string; index: number; metadata?: { sectionHeader?: string } }> = [];
  let chunkingWarnings: string[] = [];
  let chunkingMethod = 'token-based';
  
  if (hasMarkdownHeaders) {
    // Use markdown-aware chunking to preserve document structure
    const markdownChunks = chunkMarkdownByHeaders(cleanedText);
    
    // Convert to the expected format
    chunks = markdownChunks.map((chunk, index) => ({
      content: chunk.text,
      index,
      metadata: chunk.metadata
    }));
    
    chunkingMethod = 'markdown-header-aware';
    console.log(`Markdown chunking produced ${chunks.length} chunks preserving document structure`);
  } else {
    // Fall back to token-based chunking if no markdown headers found
    const chunkingResult = chunkTextByTokens(cleanedText, {
      maxTokens: 200,
      overlapTokens: 20,
      modelEncoding: 'cl100k_base',
      enableDiagnostics: true,
      enableProgressiveProcessing: true,
      strictValidation: true
    });
    
    // Convert token chunks to our format (without metadata)
    chunks = chunkingResult.chunks.map((chunk, index) => ({
      content: chunk.content,
      index,
      // No metadata for token-based chunks
    }));
    
    if (chunkingResult.warnings.length > 0) {
      chunkingWarnings.push(...chunkingResult.warnings);
    }
    
    console.log('Token-based chunking complete:', {
      totalChunks: chunks.length,
      avgTokenCount: chunkingResult.stats.avgTokenCount,
      minTokens: chunkingResult.stats.minTokenCount,
      maxTokens: chunkingResult.stats.maxTokenCount,
      totalTokens: chunkingResult.stats.totalTokens,
      processingTime: chunkingResult.stats.processingTime,
      warnings: chunkingResult.warnings.length
    });
  }

  // Validate chunking results
  if (chunks.length === 0) {
    throw new Error('Failed to chunk document text - no valid chunks produced');
  }

  // Calculate stats for the chunks
  const totalTokens = chunks.reduce((sum, chunk) => sum + chunk.content.length / 4, 0); // Rough estimate
  const tokenCounts = chunks.map(chunk => Math.ceil(chunk.content.length / 4)); // Rough estimate
  
  const stats = {
    totalChunks: chunks.length,
    avgTokenCount: Math.round(totalTokens / chunks.length) || 0,
    minTokenCount: Math.min(...tokenCounts) || 0,
    maxTokenCount: Math.max(...tokenCounts) || 0,
    totalTokens: Math.round(totalTokens),
    successRate: 1,
    processingTime: Date.now() - startTime
  };

  return {
    extractedText: cleanedText,
    chunks,
    stats,
    extraction: {
      parser: 'pymupdf4llm-sidecar',
      quality: 'high',
    },
    chunking: {
      method: chunkingMethod,
      warnings: chunkingWarnings.length > 0 ? chunkingWarnings : undefined
    }
  };
}

/**
 * Generate embeddings for text chunks using self-hosted sentence-transformers service
 * Handles batch processing and validation
 */
export async function generateEmbeddings(
  chunks: Array<{ content: string; index: number }>
): Promise<number[][]> {
  let allEmbeddings: number[][] = [];
  // Make batch size configurable via environment variable for easier tuning
  const BATCH_SIZE = parseInt(process.env.EMBEDDING_BATCH_SIZE || '64', 10);

  console.log(`Generating embeddings for ${chunks.length} chunks...`);

  // Process chunks in batches
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batchChunks = chunks.slice(i, i + BATCH_SIZE);
    const batchTexts = batchChunks.map(chunk => chunk.content);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;

    console.log(`Processing batch ${batchNum}/${Math.ceil(chunks.length / BATCH_SIZE)}`);

    // Simple retry with exponential backoff
    let retries = 3;
    let embeddings: number[][] | null = null;

    while (retries > 0 && !embeddings) {
      try {
        embeddings = await generateEmbeddingsFromService(batchTexts);

        if (embeddings.length !== batchTexts.length) {
          throw new Error(`Embedding count mismatch: expected ${batchTexts.length}, got ${embeddings.length}`);
        }

        allEmbeddings.push(...embeddings);

      } catch (error) {
        retries--;
        if (retries === 0) throw error;

        const delayMs = Math.pow(2, 4 - retries) * 1000;
        console.warn(`Batch ${batchNum} failed, retry in ${delayMs}ms (${3 - retries}/3)`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
  }

  if (allEmbeddings.length !== chunks.length) {
    throw new Error(`Total embedding count mismatch: expected ${chunks.length}, got ${allEmbeddings.length}`);
  }

  console.log(`Generated ${allEmbeddings.length} embeddings for ${chunks.length} chunks`);

  return allEmbeddings;
}

/**
 * Process plain text buffer (.txt, .md) to create chunks
 * Simplest processor - text is already extracted, just needs chunking
 */
export async function processTextToChunks(textBuffer: Buffer): Promise<PDFProcessingResult> {
  console.log('Starting plain text processing...');

  let extractedText = '';
  const warnings: string[] = [];

  try {
    extractedText = textBuffer.toString('utf-8');

    console.log('Text read completed:', {
      textLength: extractedText.length
    });

  } catch (readError) {
    console.error('Text read failed:', readError);
    throw new Error('Failed to read text file. The file may be corrupted or use unsupported encoding.');
  }

  if (!extractedText || extractedText.trim().length === 0) {
    throw new Error('Text file appears to be empty.');
  }

  const cleanedText = extractedText.trim();
  console.log('Text processing successful, final length:', cleanedText.length);

  console.log('Chunking text with robust tokenization (200 max tokens, industry standard)...');
  const chunkingResult = chunkTextByTokens(cleanedText, {
    maxTokens: 200,
    overlapTokens: 20,
    modelEncoding: 'cl100k_base',
    enableDiagnostics: true,
    enableProgressiveProcessing: true,
    strictValidation: true
  });

  console.log('Robust chunking complete:', {
    method: chunkingResult.method,
    totalChunks: chunkingResult.stats.totalChunks,
    avgTokenCount: chunkingResult.stats.avgTokenCount,
    minTokens: chunkingResult.stats.minTokenCount,
    maxTokens: chunkingResult.stats.maxTokenCount,
    totalTokens: chunkingResult.stats.totalTokens,
    successRate: chunkingResult.stats.successRate,
    processingTime: chunkingResult.stats.processingTime
  });

  if (chunkingResult.diagnostics) {
    console.log('Tokenization diagnostics:', {
      success: chunkingResult.diagnostics.success,
      textLength: chunkingResult.diagnostics.textLength,
      tokenCount: chunkingResult.diagnostics.tokenCount,
      memoryDelta: Math.round((chunkingResult.diagnostics.memoryUsage.delta) / 1024 / 1024 * 100) / 100,
      performance: chunkingResult.diagnostics.performance
    });
  }

  if (chunkingResult.warnings.length > 0) {
    console.warn('Chunking warnings:', chunkingResult.warnings);
    warnings.push(...chunkingResult.warnings);
  }

  if (chunkingResult.chunks.length === 0) {
    throw new Error('Failed to chunk document text - no valid chunks produced');
  }

  return {
    extractedText: cleanedText,
    chunks: chunkingResult.chunks,
    stats: chunkingResult.stats,
    extraction: {
      parser: 'utf-8',
      quality: 'high',
      warnings: warnings.length > 0 ? warnings : undefined
    },
    chunking: {
      method: chunkingResult.method,
      warnings: chunkingResult.warnings.length > 0 ? chunkingResult.warnings : undefined
    }
  };
}

/**
 * Process Excel/CSV buffer to extract data and create chunks
 * Converts spreadsheet data to markdown tables for semantic embedding
 */
export async function processExcelToChunks(
  excelBuffer: Buffer,
  filename: string
): Promise<PDFProcessingResult> {
  console.log('Starting Excel/CSV processing for:', filename);

  const fileExtension = filename.split('.').pop()?.toLowerCase() || '';
  const isCSV = fileExtension === 'csv';
  const warnings: string[] = [];
  let extractedText = '';

  try {
    if (isCSV) {
      const csvText = excelBuffer.toString('utf-8');
      const lines = csvText.split('\n').filter(line => line.trim());

      if (lines.length === 0) {
        throw new Error('CSV file appears to be empty.');
      }

      if (lines.length > 10000) {
        warnings.push(`CSV file truncated to 10,000 rows (original: ${lines.length} rows)`);
        lines.splice(10000);
      }

      const headers = lines[0].split(',').map(h => h.trim());
      extractedText = `CSV Data:\n\n`;
      extractedText += `| ${headers.join(' | ')} |\n`;
      extractedText += `|${headers.map(() => '---').join('|')}|\n`;

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim());
        extractedText += `| ${values.join(' | ')} |\n`;
      }

      console.log('CSV processing completed:', {
        rows: lines.length,
        columns: headers.length,
        textLength: extractedText.length
      });

    } else {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(excelBuffer);

      const sheetsData: string[] = [];
      let totalRows = 0;

      workbook.eachSheet((worksheet, sheetId) => {
        const sheetName = worksheet.name;
        const rowCount = worksheet.rowCount;

        if (rowCount === 0) {
          warnings.push(`Sheet "${sheetName}" is empty, skipped`);
          return;
        }

        if (totalRows + rowCount > 10000) {
          warnings.push(`Truncated at sheet "${sheetName}" - 10,000 row limit reached`);
          return;
        }

        let sheetText = `\n## Sheet: ${sheetName}\n\n`;
        const rows: string[][] = [];

        worksheet.eachRow((row, rowNumber) => {
          const values = row.values as any[];
          const cleanValues = values.slice(1).map(v =>
            v === null || v === undefined ? '' : String(v)
          );
          rows.push(cleanValues);
        });

        if (rows.length > 0) {
          const headers = rows[0];
          sheetText += `| ${headers.join(' | ')} |\n`;
          sheetText += `|${headers.map(() => '---').join('|')}|\n`;

          for (let i = 1; i < rows.length; i++) {
            sheetText += `| ${rows[i].join(' | ')} |\n`;
          }
        }

        sheetsData.push(sheetText);
        totalRows += rowCount;
      });

      extractedText = `Excel Workbook: ${filename}\n${sheetsData.join('\n')}`;

      console.log('Excel processing completed:', {
        sheets: workbook.worksheets.length,
        totalRows,
        textLength: extractedText.length
      });
    }

  } catch (processingError) {
    console.error('Excel/CSV processing failed:', processingError);
    throw new Error(
      `Failed to process ${isCSV ? 'CSV' : 'Excel'} file. The file may be corrupted or password-protected.`
    );
  }

  if (!extractedText || extractedText.trim().length === 0) {
    throw new Error(`${isCSV ? 'CSV' : 'Excel'} file appears to be empty or contains no data.`);
  }

  const cleanedText = extractedText.trim();
  console.log('Data extraction successful, final length:', cleanedText.length);

  console.log('Chunking text with robust tokenization (200 max tokens, industry standard)...');
  const chunkingResult = chunkTextByTokens(cleanedText, {
    maxTokens: 200,
    overlapTokens: 20,
    modelEncoding: 'cl100k_base',
    enableDiagnostics: true,
    enableProgressiveProcessing: true,
    strictValidation: true
  });

  console.log('Robust chunking complete:', {
    method: chunkingResult.method,
    totalChunks: chunkingResult.stats.totalChunks,
    avgTokenCount: chunkingResult.stats.avgTokenCount,
    minTokens: chunkingResult.stats.minTokenCount,
    maxTokens: chunkingResult.stats.maxTokenCount,
    totalTokens: chunkingResult.stats.totalTokens,
    successRate: chunkingResult.stats.successRate,
    processingTime: chunkingResult.stats.processingTime
  });

  if (chunkingResult.diagnostics) {
    console.log('Tokenization diagnostics:', {
      success: chunkingResult.diagnostics.success,
      textLength: chunkingResult.diagnostics.textLength,
      tokenCount: chunkingResult.diagnostics.tokenCount,
      memoryDelta: Math.round((chunkingResult.diagnostics.memoryUsage.delta) / 1024 / 1024 * 100) / 100,
      performance: chunkingResult.diagnostics.performance
    });
  }

  if (chunkingResult.warnings.length > 0) {
    console.warn('Chunking warnings:', chunkingResult.warnings);
    warnings.push(...chunkingResult.warnings);
  }

  if (chunkingResult.chunks.length === 0) {
    throw new Error('Failed to chunk document text - no valid chunks produced');
  }

  return {
    extractedText: cleanedText,
    chunks: chunkingResult.chunks,
    stats: chunkingResult.stats,
    extraction: {
      parser: isCSV ? 'csv-parser' : 'exceljs',
      quality: 'high',
      warnings: warnings.length > 0 ? warnings : undefined
    },
    chunking: {
      method: chunkingResult.method,
      warnings: chunkingResult.warnings.length > 0 ? chunkingResult.warnings : undefined
    }
  };
}

/**
 * Process DOCX buffer to extract text and create chunks
 * Server-side only processing using mammoth library
 */
export async function processDOCXToChunks(docxBuffer: Buffer): Promise<PDFProcessingResult> {
  console.log('Starting DOCX text extraction...');

  let extractedText = '';
  const warnings: string[] = [];

  try {
    const result = await mammoth.extractRawText({ buffer: docxBuffer });
    extractedText = result.value;

    if (result.messages && result.messages.length > 0) {
      const errorMessages = result.messages.filter(m => m.type === 'error');
      const warningMessages = result.messages.filter(m => m.type === 'warning');

      if (errorMessages.length > 0) {
        console.warn('DOCX extraction errors:', errorMessages);
        warnings.push(`${errorMessages.length} extraction errors encountered`);
      }

      if (warningMessages.length > 0) {
        console.warn('DOCX extraction warnings:', warningMessages);
        warnings.push(`${warningMessages.length} extraction warnings`);
      }
    }

    console.log('DOCX extraction completed:', {
      textLength: extractedText.length,
      warnings: warnings.length
    });

  } catch (extractionError) {
    console.error('DOCX extraction failed:', extractionError);
    throw new Error('Failed to extract text from DOCX file. The file may be corrupted or password-protected.');
  }

  if (!extractedText || extractedText.trim().length === 0) {
    throw new Error('DOCX file appears to be empty or contains no extractable text.');
  }

  const cleanedText = extractedText.trim();
  console.log('Text extraction successful, final length:', cleanedText.length);

  console.log('Chunking text with robust tokenization (200 max tokens, industry standard)...');
  const chunkingResult = chunkTextByTokens(cleanedText, {
    maxTokens: 200,
    overlapTokens: 20,
    modelEncoding: 'cl100k_base',
    enableDiagnostics: true,
    enableProgressiveProcessing: true,
    strictValidation: true
  });

  console.log('Robust chunking complete:', {
    method: chunkingResult.method,
    totalChunks: chunkingResult.stats.totalChunks,
    avgTokenCount: chunkingResult.stats.avgTokenCount,
    minTokens: chunkingResult.stats.minTokenCount,
    maxTokens: chunkingResult.stats.maxTokenCount,
    totalTokens: chunkingResult.stats.totalTokens,
    successRate: chunkingResult.stats.successRate,
    processingTime: chunkingResult.stats.processingTime
  });

  if (chunkingResult.diagnostics) {
    console.log('Tokenization diagnostics:', {
      success: chunkingResult.diagnostics.success,
      textLength: chunkingResult.diagnostics.textLength,
      tokenCount: chunkingResult.diagnostics.tokenCount,
      memoryDelta: Math.round((chunkingResult.diagnostics.memoryUsage.delta) / 1024 / 1024 * 100) / 100,
      performance: chunkingResult.diagnostics.performance
    });
  }

  if (chunkingResult.warnings.length > 0) {
    console.warn('Chunking warnings:', chunkingResult.warnings);
    warnings.push(...chunkingResult.warnings);
  }

  if (chunkingResult.chunks.length === 0) {
    throw new Error('Failed to chunk document text - no valid chunks produced');
  }

  return {
    extractedText: cleanedText,
    chunks: chunkingResult.chunks,
    stats: chunkingResult.stats,
    extraction: {
      parser: 'mammoth',
      quality: 'high',
      warnings: warnings.length > 0 ? warnings : undefined
    },
    chunking: {
      method: chunkingResult.method,
      warnings: chunkingResult.warnings.length > 0 ? chunkingResult.warnings : undefined
    }
  };
}