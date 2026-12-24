/**
 * Background upload processing service
 * Extracted from /api/upload/route.ts for async processing
 * Copied from Zotero import pattern
 */

import { createClient } from '@/lib/supabase/server';
import { createServiceRoleClient } from '@/lib/utils/supabase-service';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import {
  extractTextFromPDFOnly,
  extractTextFromDOCXOnly,
  extractTextFromTextOnly,
  extractTextFromExcelOnly
} from '@/lib/utils/pdf-processing';
import { chunkMarkdownByHeaders, type ChunkKind } from '@/lib/utils/markdown-chunking';
import { chunkTextByTokens } from '@/lib/utils/token-chunking';
import { extractMarkdownFromWordWithPandoc } from '../utils/pandoc-extraction';
import { enqueueEmbeddingJob } from '@/lib/services/embedding-queue';
import { summarizeDocument, type DocumentSummaryResult } from '@/lib/rag/document-summary';

/**
 * Antwort der Dokument-Zusammenfassung (Modul `src/lib/rag/document-summary.ts`,
 * früher Edge Function `ragbox-document-summary`). Feldform unverändert.
 */
type SummaryResponse = DocumentSummaryResult;

/**
 * Main upload processing function - runs asynchronously in background
 * Database documents.status is the single source of truth for state
 *
 * @param userId - Supabase user ID
 * @param documentId - Database document ID (already created)
 * @param storagePath - Supabase storage path
 * @param originalName - Original filename
 * @param fileSize - File size in bytes
 * @param client - Optional Supabase client. API-key callers pass a service-role client
 *                 (no session cookies exist there); without it the cookie client is used.
 */
export async function processUpload(
  userId: string,
  documentId: string,
  storagePath: string,
  originalName: string,
  fileSize: number,
  client?: SupabaseClient<Database>
) {
  try {
    console.log(`\n🚀 Starting upload processing`);
    console.log(`   User: ${userId}`);
    console.log(`   Document: ${documentId}`);
    console.log(`   File: ${originalName} (${fileSize} bytes)`);
    const uploadStartTime = Date.now();

    // Initialize Supabase client
    const supabase = client ?? await createClient();

    // Download file from storage
    console.log('Downloading file from Supabase Storage:', storagePath);
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('ragbox-docs')
      .download(storagePath);

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file from storage: ${downloadError?.message}`);
    }

    const arrayBuffer = await fileData.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // ===================================================================
    // STAGE 1: TEXT EXTRACTION
    // ===================================================================
    console.log('📄 Extracting text from file...');

    const fileExtension = storagePath.split('.').pop()?.toLowerCase() || 'pdf';
    const isDOCX = fileExtension === 'docx' || fileExtension === 'doc';
    const isText = fileExtension === 'txt' || fileExtension === 'md';
    const isExcel = fileExtension === 'xlsx' || fileExtension === 'xls' || fileExtension === 'csv';
    const isPDF = fileExtension === 'pdf';
    const isMD = fileExtension === 'md';

    let extractedText: string;

    try {
      if (isDOCX) {
        try {
          extractedText = await extractMarkdownFromWordWithPandoc(buffer, originalName);
          console.log('✅ Pandoc DOCX extraction succeeded');
        } catch (pandocError) {
          console.warn('⚠️ Pandoc extraction failed, falling back to mammoth:', pandocError instanceof Error ? pandocError.message : 'Unknown error');
          extractedText = await extractTextFromDOCXOnly(buffer);
        }
      } else if (isText) {
        extractedText = await extractTextFromTextOnly(buffer);
      } else if (isExcel) {
        extractedText = await extractTextFromExcelOnly(buffer, originalName);
      } else {
        extractedText = await extractTextFromPDFOnly(buffer);
      }

      console.log(`✅ Text extracted: ${extractedText.length} characters`);

      // Raw markdown inspection removed in production

      // Persist markdown representation for all file types
      if (isMD) {
        // The original file IS the markdown — no conversion needed
        await supabase
          .from('documents')
          .update({ markdown_path: storagePath })
          .eq('id', documentId);
        console.log('✅ Markdown path set to original .md file:', storagePath);
      } else {
        // All non-MD formats: persist extractedText as .md artifact
        const markdownStoragePath = storagePath.replace(/\.[^.]+$/, '.md');
        const markdownBuffer = Buffer.from(extractedText, 'utf8');
        const { error: markdownUploadError } = await supabase.storage
          .from('ragbox-docs')
          .upload(markdownStoragePath, markdownBuffer, {
            contentType: 'text/markdown',
            upsert: true,
          });

        if (markdownUploadError) {
          console.warn('Failed to save markdown to storage:', markdownUploadError.message);
        } else {
          console.log('✅ Markdown saved to storage:', markdownStoragePath);
          await supabase
            .from('documents')
            .update({ markdown_path: markdownStoragePath })
            .eq('id', documentId);
          console.log('✅ Markdown path stored in markdown_path column');
        }
      }
    } catch (extractionError) {
      throw new Error(`Text extraction failed: ${extractionError instanceof Error ? extractionError.message : 'Unknown error'}`);
    }

    // ===================================================================
    // STAGE 2: DOCUMENT SUMMARY
    // ===================================================================
    console.log('📝 Generating document summary...');

    let documentSummary: string;
    let summaryResponseData: SummaryResponse;

    try {
      const truncatedText = extractedText.substring(0, 50000);

      // Kein Netz-Hop mehr: das Modul läuft im App-Prozess (Provider-Timeout 60 s).
      // Eine fehlschlagende Summary kommt als extractive Zusammenfassung mit
      // fallback:true zurück und bricht den Upload NICHT ab.
      const summaryData = await summarizeDocument(truncatedText);

      if (!summaryData.success || !summaryData.summary) {
        throw new Error('Summary generation returned no summary');
      }

      documentSummary = summaryData.summary;
      console.log(`✅ Summary generated: ${summaryData.tokenCount} tokens${summaryData.fallback ? ' (fallback)' : ''}${summaryData.isStructured ? ' (structured metadata)' : ''}`);

      // Store summaryData for later metadata extraction
      summaryResponseData = summaryData;

    } catch (summaryError) {
      throw new Error(`Summary generation failed: ${summaryError instanceof Error ? summaryError.message : 'Unknown error'}`);
    }

    // ===================================================================
    // STAGE 3: TEXT CHUNKING
    // ===================================================================

    // Chunk text
    let textChunks: Array<{
      content: string;
      index: number;
      metadata?: { sectionHeader?: string; section?: string; page?: number | null; kind?: ChunkKind };
    }>;

    try {
      console.log('🔪 Chunking text...');

      let chunks;
      let chunkingMethod: string;

      if (isPDF || isDOCX || isMD || isExcel) {
        const hasMarkdownHeaders = /#{2,}\s+/.test(extractedText);
        if (hasMarkdownHeaders) {
          const markdownChunks = chunkMarkdownByHeaders(extractedText);
          chunks = markdownChunks.map((chunk, index) => ({
            content: chunk.text,
            index,
            metadata: chunk.metadata,
          }));
          chunkingMethod = 'markdown-header-aware';
          console.log(`Markdown chunking produced ${chunks.length} chunks preserving document structure`);
        } else {
          const result = chunkTextByTokens(extractedText, {
            maxTokens: 200,
            overlapTokens: 20,
            modelEncoding: 'cl100k_base',
            enableDiagnostics: true,
            enableProgressiveProcessing: true,
            strictValidation: true,
          });
          chunks = result.chunks.map(chunk => ({
            ...chunk,
            metadata: { kind: 'text' as ChunkKind },
          }));
          chunkingMethod = 'token-based';
        }
      } else {
        const result = chunkTextByTokens(extractedText, {
          maxTokens: 200,
          overlapTokens: 20,
          modelEncoding: 'cl100k_base',
          enableDiagnostics: true,
          enableProgressiveProcessing: true,
          strictValidation: true,
        });
        chunks = result.chunks.map(chunk => ({
          ...chunk,
          metadata: { kind: 'text' as ChunkKind },
        }));
        chunkingMethod = result.method;
      }

      if (chunks.length === 0) {
        throw new Error('Text chunking produced zero chunks');
      }

      textChunks = chunks;
      console.log(`✅ Created ${textChunks.length} chunks using ${chunkingMethod} method`);

    } catch (chunkingError) {
      throw new Error(`Text chunking failed: ${chunkingError instanceof Error ? chunkingError.message : 'Unknown error'}`);
    }

    // ===================================================================
    // STAGE 4: UPDATE DOCUMENT WITH SUMMARY (NO EMBEDDINGS YET)
    // ===================================================================
    try {
      const updateData: any = {
        document_summary: documentSummary
        // summary_embedding will be filled by worker
      };

      // If structured metadata available, store it (pass through all fields)
      if (summaryResponseData.metadata && summaryResponseData.isStructured) {
        // Pass through ALL metadata fields from Edge Function
        // Edge Function only includes fields it found, so we store everything it returns
        updateData.metadata = {
          source: "summary_extraction",
          normalized: summaryResponseData.metadata
        };

        console.log(`✅ Storing structured metadata for document ${documentId}:`, {
          fields: Object.keys(summaryResponseData.metadata),
          hasExtended: !!(summaryResponseData.metadata.publisher || summaryResponseData.metadata.volume)
        });
      }

      await supabase
        .from('documents')
        .update(updateData)
        .eq('id', documentId);

      console.log('✅ Document summary updated');

    } catch (updateError) {
      throw new Error(`Failed to update document summary: ${updateError instanceof Error ? updateError.message : 'Unknown error'}`);
    }

    // ===================================================================
    // STAGE 5: CHUNK STORAGE (WITHOUT EMBEDDINGS)
    // ===================================================================
    console.log('💾 Storing chunks...');

    try {
      console.log('=== CHUNK STORAGE ===');
      console.log('textChunks.length:', textChunks.length);

      const nameWithoutExtension = originalName.replace(/\.[^.]+$/, '');

      const chunks = textChunks.map((textChunk, index) => {
        const contextPrefix = process.env.CONTEXTUAL_CHUNKS === '1'
          ? [nameWithoutExtension, documentSummary.substring(0, 300), textChunk.metadata?.sectionHeader]
              .filter(Boolean)
              .join(' — ')
              .replace(/\s+/g, ' ')
              .trim()
              .substring(0, 600)
          : null;

        return {
          document_id: documentId,
          content: textChunk.content,
          chunk_index: index,
          context_prefix: contextPrefix,
          page: textChunk.metadata?.page ?? null,
          section: textChunk.metadata?.section ?? textChunk.metadata?.sectionHeader ?? null,
          kind: textChunk.metadata?.kind ?? null,
          embedding: null, // Will be filled by worker
          user_id: userId
        };
      });

      console.log('Prepared chunks for storage:', chunks.length);

      // Validate sequential indices
      const expectedIndices = chunks.map((_, i) => i);
      const actualIndices = chunks.map(c => c.chunk_index);
      const indicesMatch = expectedIndices.every((val, i) => val === actualIndices[i]);
      console.log('Chunk indices are sequential:', indicesMatch);

      if (!indicesMatch) {
        throw new Error('Chunk indices are not sequential - data integrity violation');
      }

      // Insert chunks in batches and collect IDs
      const CHUNK_INSERT_BATCH_SIZE = 100;
      let totalInserted = 0;
      const allChunkIds: string[] = [];

      for (let i = 0; i < chunks.length; i += CHUNK_INSERT_BATCH_SIZE) {
        const batchToInsert = chunks.slice(i, i + CHUNK_INSERT_BATCH_SIZE);
        const batchNumber = Math.floor(i / CHUNK_INSERT_BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(chunks.length / CHUNK_INSERT_BATCH_SIZE);

        console.log(`=== BATCH ${batchNumber}/${totalBatches} ===`);

        try {
          const { data: insertResult, error: chunksError } = await supabase
            .from('document_chunks')
            .insert(batchToInsert)
            .select('id, chunk_index')
            .order('chunk_index');

          if (chunksError) {
            console.error(`Batch ${batchNumber} insert error:`, chunksError);
            throw chunksError;
          }

          const insertedCount = insertResult?.length || 0;
          totalInserted += insertedCount;

          // Collect chunk IDs in order
          if (insertResult) {
            allChunkIds.push(...insertResult.map(r => r.id));
          }

          console.log(`Batch ${batchNumber} success: inserted ${insertedCount}/${batchToInsert.length} chunks`);

          if (insertedCount !== batchToInsert.length) {
            const missingCount = batchToInsert.length - insertedCount;
            console.error(`🚨 CRITICAL: Partial batch insert! Missing ${missingCount} chunks from batch ${batchNumber}`);
            throw new Error(`Partial batch insert: only ${insertedCount}/${batchToInsert.length} chunks inserted in batch ${batchNumber}`);
          }

        } catch (batchError) {
          console.error(`Batch ${batchNumber} processing failed:`, batchError);
          throw batchError;
        }
      }

      console.log(`=== STORAGE COMPLETE ===`);
      console.log(`Total chunks inserted: ${totalInserted}/${chunks.length}`);

      if (totalInserted !== chunks.length) {
        throw new Error(`Incomplete chunk storage: ${totalInserted}/${chunks.length} chunks stored`);
      }

      // Validate content preservation
      console.log('=== CONTENT PRESERVATION VALIDATION ===');
      const { count: actualChunks, error: validationError } = await supabase
        .from('document_chunks')
        .select('*', { count: 'exact', head: true })
        .eq('document_id', documentId)
        .eq('user_id', userId);

      if (validationError) {
        console.error('Validation query failed:', validationError);
        throw new Error('Failed to validate chunk preservation');
      }

      const expectedChunks = textChunks.length;

      if (actualChunks !== expectedChunks) {
        throw new Error(`🚨 CONTENT PRESERVATION FAILED: ${actualChunks}/${expectedChunks} chunks stored`);
      }

      console.log('✅ CONTENT PRESERVATION VALIDATED: 100% document coverage confirmed');

      // ===================================================================
      // STAGE 6: ENQUEUE EMBEDDING JOBS (WORKER WILL WRITE EMBEDDINGS)
      // ===================================================================
      console.log('=== ENQUEUEING EMBEDDING JOBS ===');

      // Summary embedding job
      console.log('📝 Enqueueing summary embedding job...');
      const summaryJobId = await enqueueEmbeddingJob(userId, {
        type: 'summary',
        texts: [documentSummary],
        document_id: documentId,
        metadata: { source: 'upload_processor', filename: originalName }
      });
      console.log(`✅ Summary embedding job enqueued: ${summaryJobId}`);

      // Chunks embedding job
      console.log('🔢 Enqueueing chunk embeddings job...');

      // Safety check: Validate chunk_ids before enqueueing (Task #376: Fail-fast validation)
      if (!Array.isArray(allChunkIds) || allChunkIds.length === 0) {
        throw new Error(`Cannot enqueue chunks job: chunk_ids array is invalid (length: ${allChunkIds?.length || 0})`);
      }
      console.log(`✅ Validated chunk_ids array: ${allChunkIds.length} IDs ready for enqueueing`);

      const chunksJobId = await enqueueEmbeddingJob(userId, {
        type: 'chunks',
        chunk_ids: allChunkIds,
        document_id: documentId,
        metadata: {
          source: 'upload_processor',
          filename: originalName,
          chunk_count: textChunks.length
        }
      });
      console.log(`✅ Chunk embeddings job enqueued: ${chunksJobId}`);

      // ===================================================================
      // FIRE-AND-FORGET: Jobs process asynchronously
      // Workers will update document status to 'completed' when done
      // ===================================================================
      console.log('✅ Upload processing complete - embedding jobs queued for async processing');
      console.log(`   Workers will process ${textChunks.length} chunks asynchronously`);
      console.log(`   Document will auto-update to "completed" when embeddings finish`);

    } catch (storageError) {
      console.error('=== CHUNK STORAGE FAILED - INITIATING ROLLBACK ===');
      console.error('Error details:', storageError);

      // Complete rollback per basket-retrieval.md - delete chunks, storage file, and document

      // Step 1: Fetch document to get storage_path
      let storagePath: string | null = null;
      try {
        const { data: doc } = await supabase
          .from('documents')
          .select('storage_path')
          .eq('id', documentId)
          .single();
        storagePath = doc?.storage_path || null;
      } catch (fetchError) {
        console.error('Failed to fetch document for storage cleanup:', fetchError);
      }

      // Step 2: Delete chunks
      try {
        const { error: cleanupError } = await supabase
          .from('document_chunks')
          .delete()
          .eq('document_id', documentId);

        if (cleanupError) {
          console.error('Failed to cleanup chunks during rollback:', cleanupError);
        } else {
          console.log('✅ Rolled back inserted chunks');
        }
      } catch (rollbackError) {
        console.error('Rollback chunk cleanup failed:', rollbackError);
      }

      // Step 3: Delete storage file (don't block on storage errors)
      if (storagePath) {
        try {
          const serviceClient = createServiceRoleClient();
          const { error: storageDeleteError } = await serviceClient.storage
            .from('ragbox-docs')
            .remove([storagePath]);

          if (storageDeleteError) {
            console.error('⚠️ Failed to delete storage file during rollback:', storageDeleteError);
          } else {
            console.log('✅ Storage file deleted');
          }
        } catch (storageDeleteError) {
          console.error('⚠️ Storage deletion error (continuing):', storageDeleteError);
        }
      }

      // Step 4: Delete document record
      try {
        const { error: deleteError } = await supabase
          .from('documents')
          .delete()
          .eq('id', documentId);

        if (deleteError) {
          console.error('Failed to delete document during rollback:', deleteError);
        } else {
          console.log('✅ Document deleted (complete rollback)');
        }
      } catch (deleteRollbackError) {
        console.error('Delete rollback failed:', deleteRollbackError);
      }

      console.error('=== ROLLBACK COMPLETE ===');

      throw new Error(`Chunk storage failed: ${storageError instanceof Error ? storageError.message : 'Unknown error'}`);
    }

    const totalTime = ((Date.now() - uploadStartTime) / 1000).toFixed(2);
    console.log(`\n🎉 Upload completed for document ${documentId} in ${totalTime}s`);

  } catch (error) {
    console.error('Upload processing failed:', error);

    // Complete rollback per basket-retrieval.md - delete chunks, storage file, and document
    try {
      const supabase = client ?? await createClient();

      // Step 1: Fetch document to get storage_path
      let storagePath: string | null = null;
      try {
        const { data: doc } = await supabase
          .from('documents')
          .select('storage_path')
          .eq('id', documentId)
          .single();
        storagePath = doc?.storage_path || null;
      } catch (fetchError) {
        console.error('Failed to fetch document for storage cleanup:', fetchError);
      }

      // Step 2: Delete chunks
      try {
        await supabase
          .from('document_chunks')
          .delete()
          .eq('document_id', documentId);
        console.log('✅ Chunks deleted');
      } catch (chunksError) {
        console.error('Failed to delete chunks during rollback:', chunksError);
      }

      // Step 3: Delete storage file (don't block on storage errors)
      if (storagePath) {
        try {
          const serviceClient = createServiceRoleClient();
          const { error: storageDeleteError } = await serviceClient.storage
            .from('ragbox-docs')
            .remove([storagePath]);

          if (storageDeleteError) {
            console.error('⚠️ Failed to delete storage file during rollback:', storageDeleteError);
          } else {
            console.log('✅ Storage file deleted');
          }
        } catch (storageDeleteError) {
          console.error('⚠️ Storage deletion error (continuing):', storageDeleteError);
        }
      }

      // Step 4: Delete document record
      await supabase
        .from('documents')
        .delete()
        .eq('id', documentId);
      console.log('✅ Document deleted (complete rollback)');
    } catch (deleteError) {
      console.error('Failed to delete document during rollback:', deleteError);
    }

    // Re-throw for logging
    throw error;
  }
}
