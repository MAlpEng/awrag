/**
 * Shared Embedding Worker Logic
 * Task #368 - 2026-01-15
 *
 * Reusable functions for both CPU and GPU embedding workers
 * Follows DRY principle - zero code duplication between workers
 *
 * All functions take dependencies as parameters (dependency injection pattern)
 * No global state - easy to test and maintain
 */

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Job type definition (matches database schema)
 */
export interface Job {
  id: string;
  user_id: string;
  status: string;
  target?: string;
  payload: {
    type: 'summary' | 'chunks' | 'query';
    texts?: string[]; // Optional - chunks jobs fetch from DB
    document_id?: string;
    chunk_ids?: string[];
    metadata?: Record<string, unknown>;
  };
  attempts: number;
}

/**
 * Sleep helper for polling intervals
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Build the text used for embedding.
 * Prepend the stored context prefix (Contextual Retrieval) if present.
 */
const embeddingInput = (c: { content: string; context_prefix?: string | null }) =>
  c.context_prefix ? `${c.context_prefix}\n\n${c.content}` : c.content;

/**
 * Fetch chunk texts from database for chunks jobs
 * @param supabase - Supabase client (service role)
 * @param chunkIds - Array of chunk UUIDs
 * @param userId - User ID for RLS verification
 * @returns Array of chunk texts ordered by chunk_index
 */
export async function fetchChunkTexts(
  supabase: SupabaseClient,
  chunkIds: string[],
  userId: string
): Promise<string[]> {
  // 40, nicht 200: nginx vor api.awrag.io bricht eine `id=in.(...)`-Abfrage mit
  // laengerer URL mit `502 Bad Gateway` ab, nicht mit 414. Ursache im Error-Log
  // benannt: "upstream sent too big header while reading response header from
  // upstream" — der Default `proxy_buffer_size 4k` reicht fuer den Antwort-Header
  // dieser Abfrage nicht. Gemessen am 24.12.2026 gegen `/rest/v1/document_chunks`
  // (echte Chunk-IDs, 37 Zeichen je UUID): 20 IDs = 907 B URL → 200,
  // 50 = 2.017 B → 200, 90 = 3.497 B → 200, 100 = 3.867 B → 502.
  // Die Grenze liegt also zwischen 90 und 100 IDs; 40 IDs = 1,6 KiB = 40 % davon.
  // Folge vorher: jeder Job mit mehr als ~90 Chunk-IDs verbrannte drei Versuche,
  // das Dokument blieb auf `processing` mit `embedding is null`.
  const BATCH_SIZE = 40;
  let chunks;

  // For small queries, use single query (no batching overhead)
  if (chunkIds.length <= BATCH_SIZE) {
    const { data, error } = await supabase
      .from('document_chunks')
      .select('id, content, chunk_index, context_prefix')
      .in('id', chunkIds)
      .eq('user_id', userId)  // Security: verify ownership
      .order('chunk_index', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch chunks: ${error.message}`);
    }

    chunks = data;
  } else {
    // For large queries, batch to keep the request URL (and therefore the
    // upstream response header) inside nginx's proxy_buffer_size
    const allChunks = [];
    const batchCount = Math.ceil(chunkIds.length / BATCH_SIZE);

    for (let i = 0; i < chunkIds.length; i += BATCH_SIZE) {
      const batch = chunkIds.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;

      console.log(`   📦 Fetching batch ${batchNumber}/${batchCount} (${batch.length} chunks)`);

      const { data, error } = await supabase
        .from('document_chunks')
        .select('id, content, chunk_index, context_prefix')
        .in('id', batch)
        .eq('user_id', userId)  // CRITICAL: RLS check per batch
        .order('chunk_index', { ascending: true });

      if (error) {
        throw new Error(`Failed to fetch chunks (batch ${batchNumber}/${batchCount}): ${error.message}`);
      }

      allChunks.push(...(data || []));
    }

    chunks = allChunks;
  }

  // Validation: Ensure all chunks were fetched (same for both paths)
  if (!chunks || chunks.length !== chunkIds.length) {
    throw new Error(
      `Chunk count mismatch: expected ${chunkIds.length}, got ${chunks?.length || 0}`
    );
  }

  // Return texts in correct order (by chunk_index)
  return chunks.map(embeddingInput);
}

/**
 * Mark job as processing
 * @param jobId - Job UUID
 * @param supabase - Supabase client (service role)
 */
export async function markJobProcessing(jobId: string, supabase: SupabaseClient): Promise<void> {
  const { error } = await supabase
    .from('embedding_jobs')
    .update({
      status: 'processing',
      started_at: new Date().toISOString(),
    })
    .eq('id', jobId);

  if (error) {
    console.error(`❌ Failed to mark job ${jobId} as processing:`, error);
    throw error;
  }
}

/**
 * Mark job as completed with embeddings result
 * @param jobId - Job UUID
 * @param embeddings - Generated embeddings array
 * @param processingTimeMs - Processing time in milliseconds
 * @param supabase - Supabase client (service role)
 */
export async function markJobCompleted(
  jobId: string,
  embeddings: number[][],
  processingTimeMs: number,
  supabase: SupabaseClient
): Promise<void> {
  const { error } = await supabase
    .from('embedding_jobs')
    .update({
      status: 'completed',
      result: {
        processing_time_ms: processingTimeMs,
      },
      completed_at: new Date().toISOString(),
      // Ein 'completed' mit gefuellter error_message ist irrefuehrend: der
      // Fehler stammt dann aus einem frueheren Versuch, der in einem spaeteren
      // Versuch erfolgreich war (die Zeile blieb einfach stehen). Karte
      // t_9fec4a66 hat genau daran die Diagnose "Job ist fertig, obwohl das
      // Batch-Update fehlschlug" festgemacht. Ein Lauf, dessen writeResults()
      // wirft, erreicht diese Funktion nie - er laeuft in markJobFailed().
      error_message: null,
      next_retry_at: null,
    })
    .eq('id', jobId);

  if (error) {
    console.error(`❌ Failed to mark job ${jobId} as completed:`, error);
    throw error;
  }
}

/**
 * Mark job as failed with exponential backoff retry logic
 * Retry delays: 5s, 25s, 125s (5^attempt)
 * Max 3 attempts, then permanent failure
 *
 * @param jobId - Job UUID
 * @param attempts - Current attempt count (0-indexed)
 * @param errorMessage - Error message (truncated to 1000 chars)
 * @param supabase - Supabase client (service role)
 */
export async function markJobFailed(
  jobId: string,
  attempts: number,
  errorMessage: string,
  supabase: SupabaseClient
): Promise<void> {
  const nextAttempt = attempts + 1;
  const retryDelaySeconds = Math.pow(5, nextAttempt); // 5s, 25s, 125s

  const updates: any = {
    status: 'failed', // Keep as 'failed' for retry queue processing
    attempts: nextAttempt,
    error_message: errorMessage.substring(0, 1000), // Truncate to 1000 chars
  };

  // Set next retry time if we haven't exhausted attempts
  if (nextAttempt < 3) {
    const nextRetryAt = new Date(Date.now() + retryDelaySeconds * 1000);
    updates.next_retry_at = nextRetryAt.toISOString();
    console.log(`   ⏰ Next retry in ${retryDelaySeconds}s (attempt ${nextAttempt + 1}/3)`);
  } else {
    console.log(`   ❌ Max attempts reached (3/3), permanently failed`);
  }

  const { error } = await supabase.from('embedding_jobs').update(updates).eq('id', jobId);

  if (error) {
    console.error(`❌ Failed to mark job ${jobId} as failed:`, error);
    throw error;
  }
}

/**
 * Call embedding service (CPU or GPU) with automatic batching
 * Embedding service has a max batch size of 64 texts per request
 * For large jobs (e.g., 667 chunks), automatically splits into batches
 *
 * Uses AbortController for 30s timeout per batch
 *
 * @param texts - Text array to embed
 * @param serviceUrl - Embedding service URL (CPU or GPU)
 * @param apiKey - API key for authentication
 * @returns Embeddings array (768-dimensional vectors)
 */
export async function generateEmbeddings(
  texts: string[],
  serviceUrl: string,
  apiKey: string
): Promise<number[][]> {
  const BATCH_SIZE = 64; // Embedding service max batch size

  // Single batch - send directly
  if (texts.length <= BATCH_SIZE) {
    return await generateEmbeddingsBatch(texts, serviceUrl, apiKey);
  }

  // Multiple batches - split and process sequentially
  console.log(`   📦 Batching ${texts.length} texts into ${Math.ceil(texts.length / BATCH_SIZE)} batches of ${BATCH_SIZE}`);

  const allEmbeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(texts.length / BATCH_SIZE);

    console.log(`   📦 Processing batch ${batchNum}/${totalBatches} (${batch.length} texts)`);

    const batchEmbeddings = await generateEmbeddingsBatch(batch, serviceUrl, apiKey);
    allEmbeddings.push(...batchEmbeddings);
  }

  console.log(`   ✅ All batches complete: ${allEmbeddings.length} embeddings generated`);
  return allEmbeddings;
}

/**
 * Call embedding service for a single batch (≤64 texts)
 * Internal helper for generateEmbeddings
 *
 * @param texts - Text array to embed (max 64)
 * @param serviceUrl - Embedding service URL
 * @param apiKey - API key for authentication
 * @returns Embeddings array
 */
async function generateEmbeddingsBatch(
  texts: string[],
  serviceUrl: string,
  apiKey: string
): Promise<number[][]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120000); // 120s timeout

  try {
    const response = await fetch(`${serviceUrl}/embed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ texts }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Embedding service error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    return data.embeddings;
  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      throw new Error('Embedding service timeout (120s exceeded)');
    }

    throw new Error(`Failed to generate embeddings: ${error.message}`);
  }
}

/**
 * Dokument auf 'completed' setzen, sobald beide Voraussetzungen erfuellt sind:
 * Summary-Embedding vorhanden UND kein Chunk mehr ohne Vektor.
 *
 * Karte t_9fec4a66: das Dokument war eine Einbahnstrasse - `completed` wurde
 * ausschliesslich im Chunks-Zweig gesetzt, und auch dort nur, wenn zufaellig
 * schon ein summary_embedding existierte. Kam das Summary-Embedding spaeter
 * (Retry, Watchdog), blieb das Dokument fuer immer auf 'processing'. Deshalb
 * pruefen jetzt beide Zweige dieselbe Bedingung.
 */
async function maybeMarkDocumentCompleted(
  documentId: string,
  userId: string,
  supabase: SupabaseClient
): Promise<void> {
  const { data: doc, error: docError } = await supabase
    .from('documents')
    .select('summary_embedding')
    .eq('id', documentId)
    .eq('user_id', userId)
    .single();

  if (docError) {
    console.error(
      `⚠️  Statuspruefung fuer Dokument ${documentId} fehlgeschlagen:`,
      docError.message
    );
    return;
  }

  if (!doc?.summary_embedding) {
    return;
  }

  const { count, error: countError } = await supabase
    .from('document_chunks')
    .select('id', { count: 'exact', head: true })
    .eq('document_id', documentId)
    .is('embedding', null);

  if (countError) {
    console.error(
      `⚠️  Chunk-Zaehlung fuer Dokument ${documentId} fehlgeschlagen:`,
      countError.message
    );
    return;
  }

  if ((count ?? 0) > 0) {
    return; // es fehlen noch Chunk-Embeddings
  }

  const { error: statusError } = await supabase
    .from('documents')
    .update({ status: 'completed' })
    .eq('id', documentId)
    .eq('user_id', userId);

  if (statusError) {
    // Chunks sind geschrieben, der Job ist inhaltlich fertig. Ein Throw
    // wuerde alles neu embedden, also nur melden: der Watchdog
    // (requeue_stuck_document_embeddings) holt das Dokument wieder ab.
    console.error(
      `⚠️  documents.status nicht auf 'completed' gesetzt (${documentId}):`,
      statusError.message
    );
    return;
  }

  console.log(`   ✅ Document ${documentId} marked as completed`);
}

/**
 * Write embedding results to database based on job type
 * Routes to appropriate table update based on job type
 *
 * @param job - Job with payload containing type and IDs
 * @param embeddings - Generated embeddings array
 * @param supabase - Supabase client (service role)
 */
export async function writeResults(
  job: Job,
  embeddings: number[][],
  supabase: SupabaseClient
): Promise<void> {
  const { type, document_id, chunk_ids } = job.payload;

  if (type === 'summary' && document_id) {
    // Update document summary_embedding
    const { error } = await supabase
      .from('documents')
      .update({
        summary_embedding: embeddings[0] as any,
      })
      .eq('id', document_id)
      .eq('user_id', job.user_id); // Security: ensure user owns document

    if (error) {
      throw new Error(`Failed to update document summary_embedding: ${error.message}`);
    }

    console.log(`   ✅ Updated summary_embedding for document ${document_id}`);

    // Beide Bedingungen pruefen: erst dann ist das Dokument fertig (Karte
    // t_9fec4a66 - vorher blieb es auf 'processing', wenn nur der Summary-Job
    // nachgeholt wurde).
    await maybeMarkDocumentCompleted(document_id, job.user_id, supabase);
  } else if (type === 'chunks' && chunk_ids && chunk_ids.length > 0) {
    // Batch update chunk embeddings with RPC batching (Task #388: Fix timeout for 1000+ chunks)
    // Task #377: Read batching at 200 chunks
    // Task #378: RPC function for fast updates
    // Task #388: RPC call batching to prevent statement timeout
    //
    // 25, nicht 200: nginx vor api.awrag.io bricht Request-Bodies ab 1 MiB ab
    // (`client_max_body_size 1m` in /etc/nginx/sites-available/api.awrag.io;
    // nur /storage/v1/ hat 50m), und zwar mit einer HTML-413-Seite, die der
    // Worker als Job-Fehler verbucht. Ein Job mit 200 Chunk-IDs war damit
    // 3,3 MB und konnte NIE durchlaufen.
    //
    // Gemessen am echten Service-Response (POST /embed auf 127.0.0.1:8011,
    // 768 Dims, Werte mit 17-18 Stellen): 16.759 Bytes JSON je Vektor, also
    // 16.5 KiB je Chunk im RPC-Body (1.000 = 16.9 KiB, 82 = 1.35 MiB,
    // 100 = 1.6 MiB, 200 = 3.3 MiB). 1 MiB / 16.5 KiB = 62 Chunks als harte
    // Grenze; 25 Chunks = 420 KiB = 40 % des Limits, also 2,5x Luft fuer
    // laengere Vektoren oder neue nginx-/Proxy-Puffer.
    const BATCH_SIZE = 25;

    // Small updates (≤ BATCH_SIZE chunks) - single RPC call
    if (chunk_ids.length <= BATCH_SIZE) {
      const { data: updatedCount, error } = await supabase.rpc('bulk_update_chunk_embeddings', {
        p_chunk_ids: chunk_ids,
        p_embeddings: embeddings,
        p_user_id: job.user_id
      });

      if (error) {
        throw new Error(`Failed to batch update chunk embeddings: ${error.message}`);
      }

      console.log(`   ✅ Batch updated ${updatedCount} chunk embeddings in single query`);
    } else {
      // Large updates (> BATCH_SIZE chunks) - batch RPC calls to stay under nginx's 1m body limit
      const batchCount = Math.ceil(chunk_ids.length / BATCH_SIZE);
      let totalUpdated = 0;

      for (let i = 0; i < chunk_ids.length; i += BATCH_SIZE) {
        const chunkIdBatch = chunk_ids.slice(i, i + BATCH_SIZE);
        const embeddingBatch = embeddings.slice(i, i + BATCH_SIZE);
        const batchNumber = Math.floor(i / BATCH_SIZE) + 1;

        console.log(`   📦 Updating batch ${batchNumber}/${batchCount} (${chunkIdBatch.length} chunks)`);

        const { data: updatedCount, error } = await supabase.rpc('bulk_update_chunk_embeddings', {
          p_chunk_ids: chunkIdBatch,
          p_embeddings: embeddingBatch,
          p_user_id: job.user_id
        });

        if (error) {
          throw new Error(`Failed to update batch ${batchNumber}/${batchCount}: ${error.message}`);
        }

        totalUpdated += updatedCount;
      }

      console.log(`   ✅ Batch updated ${totalUpdated} chunk embeddings across ${batchCount} RPC calls`);
    }

    // Check if document is fully processed after chunks complete
    if (document_id) {
      await maybeMarkDocumentCompleted(document_id, job.user_id, supabase);
    }
  } else if (type === 'query') {
    // Query embeddings are stored in job result only, no DB writes needed
    console.log(`   ✅ Query embeddings stored in job result`);
  } else {
    console.warn(`   ⚠️ Unknown job type or missing document_id/chunk_ids, skipping DB write`);
  }
}

/**
 * Process a single job end-to-end
 * 1. Generate embeddings
 * 2. Write results to database
 * 3. Mark job completed
 * On error: mark job failed with retry
 *
 * @param job - Job to process
 * @param serviceUrl - Embedding service URL (CPU or GPU)
 * @param apiKey - API key for authentication
 * @param supabase - Supabase client (service role)
 */
export async function processJob(
  job: Job,
  serviceUrl: string,
  apiKey: string,
  supabase: SupabaseClient
): Promise<void> {
  const startTime = Date.now();

  try {
    // Validate job has payload
    if (!job.payload) {
      throw new Error('Job missing payload - check database RPC function');
    }

    // Fetch texts for chunks jobs if not provided in payload
    let textsToEmbed: string[];
    if (job.payload.type === 'chunks' && !job.payload.texts) {
      // Debug logging for chunk job payloads (helps diagnose issues)
      console.log(`   🔍 DEBUG: chunk_ids type: ${typeof job.payload.chunk_ids}, is array: ${Array.isArray(job.payload.chunk_ids)}, count: ${job.payload.chunk_ids?.length || 0}`);

      // Safe validation using optional chaining (Task #376: Fix unsafe .length access)
      if (!Array.isArray(job.payload.chunk_ids) || !job.payload.chunk_ids?.length) {
        throw new Error(`Chunks job missing valid chunk_ids array (got: ${typeof job.payload.chunk_ids})`);
      }
      if (!job.payload.document_id) {
        throw new Error('Chunks job missing document_id');
      }
      console.log(`   📥 Fetching ${job.payload.chunk_ids.length} chunks from database...`);
      textsToEmbed = await fetchChunkTexts(supabase, job.payload.chunk_ids, job.user_id);
    } else {
      // Summary and query jobs use texts from payload
      if (!job.payload.texts || !Array.isArray(job.payload.texts)) {
        throw new Error(`Job type ${job.payload.type} requires texts array in payload (got: ${typeof job.payload.texts})`);
      }
      textsToEmbed = job.payload.texts;
    }

    console.log(
      `📋 Processing job ${job.id} (type: ${job.payload.type}, target: ${job.target || 'unknown'}, attempt: ${
        job.attempts + 1
      }/3, texts: ${textsToEmbed.length})`
    );

    // 1. Call embedding service
    const embeddings = await generateEmbeddings(textsToEmbed, serviceUrl, apiKey);

    if (embeddings.length !== textsToEmbed.length) {
      throw new Error(
        `Embedding count mismatch: expected ${textsToEmbed.length}, got ${embeddings.length}`
      );
    }

    // 2. Write results to database
    await writeResults(job, embeddings, supabase);

    // 3. Mark job completed
    const processingTime = Date.now() - startTime;
    await markJobCompleted(job.id, embeddings, processingTime, supabase);

    console.log(`✅ Job ${job.id} completed in ${processingTime}ms`);
  } catch (error: any) {
    // Mark job failed with retry
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`❌ Job ${job.id} failed (attempt ${job.attempts + 1}/3):`, errorMessage);

    await markJobFailed(job.id, job.attempts, errorMessage, supabase);
  }
}
