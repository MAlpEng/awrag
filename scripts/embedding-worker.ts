#!/usr/bin/env tsx
import { config } from 'dotenv';

// Load environment variables explicitly (dotenv/config doesn't load .env.production without NODE_ENV)
config({ path: '.env.production.local' }); // Production server
config({ path: '.env.production' }); // Production defaults
config(); // .env fallback for local dev

/**
 * Embedding Job Queue Worker
 * Standalone process that polls for pending embedding jobs and processes them on CPU server
 * Uses FOR UPDATE SKIP LOCKED for exactly-once processing semantics
 *
 * Usage:
 *   Development: npm run worker:embedding:dev
 *   Production: Managed by systemd (ragbox-embedding-worker.service)
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase/types';

// Environment validation
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const EMBEDDING_SERVICE_URL = process.env.EMBEDDING_SERVICE_URL || 'http://127.0.0.1:8000';
const EMBEDDING_API_KEY = process.env.EMBEDDING_API_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

if (!EMBEDDING_API_KEY) {
  console.error('❌ Missing EMBEDDING_API_KEY');
  process.exit(1);
}

// Supabase client with service role (bypasses RLS)
const supabase = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Type definitions
interface Job {
  id: string;
  user_id: string;
  status: string;
  payload: {
    type: 'summary' | 'chunks' | 'query';
    texts: string[];
    document_id?: string;
    chunk_ids?: string[];
    metadata?: Record<string, unknown>;
  };
  attempts: number;
}

// Graceful shutdown handling
let isShuttingDown = false;

process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, shutting down gracefully...');
  isShuttingDown = true;
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received, shutting down gracefully...');
  isShuttingDown = true;
});

/**
 * Sleep helper
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Get next job from queue using FOR UPDATE SKIP LOCKED
 */
async function getNextJob(): Promise<Job | null> {
  try {
    const { data, error } = await supabase.rpc('get_next_embedding_job');

    if (error) {
      console.error('❌ Error fetching next job:', error);
      return null;
    }

    if (!data || (Array.isArray(data) && data.length === 0)) {
      return null;
    }

    // RPC returns array with single row
    const job = Array.isArray(data) ? data[0] : data;
    return job as Job;
  } catch (error) {
    console.error('❌ Exception in getNextJob:', error);
    return null;
  }
}

/**
 * Mark job as processing
 */
async function markJobProcessing(jobId: string): Promise<void> {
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
 * Mark job as completed
 */
async function markJobCompleted(
  jobId: string,
  embeddings: number[][],
  processingTimeMs: number
): Promise<void> {
  const { error } = await supabase
    .from('embedding_jobs')
    .update({
      status: 'completed',
      result: {
        embeddings,
        processing_time_ms: processingTimeMs,
      },
      completed_at: new Date().toISOString(),
    })
    .eq('id', jobId);

  if (error) {
    console.error(`❌ Failed to mark job ${jobId} as completed:`, error);
    throw error;
  }
}

/**
 * Mark job as failed with retry logic
 */
async function markJobFailed(
  jobId: string,
  attempts: number,
  errorMessage: string
): Promise<void> {
  const nextAttempt = attempts + 1;
  const retryDelaySeconds = Math.pow(5, nextAttempt); // 5s, 25s, 125s

  const updates: any = {
    status: nextAttempt >= 3 ? 'failed' : 'failed', // Keep as 'failed' for retry queue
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
 * Call CPU embedding service
 */
async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

  try {
    const response = await fetch(`${EMBEDDING_SERVICE_URL}/embed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${EMBEDDING_API_KEY}`,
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
      throw new Error('Embedding service timeout (30s exceeded)');
    }

    throw new Error(`Failed to generate embeddings: ${error.message}`);
  }
}

/**
 * Write embedding results to database based on job type
 */
async function writeResults(job: Job, embeddings: number[][]): Promise<void> {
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
  } else if (type === 'chunks' && chunk_ids && chunk_ids.length > 0) {
    // Batch update chunk embeddings
    // Note: This assumes chunk_ids and embeddings arrays are aligned
    for (let i = 0; i < chunk_ids.length; i++) {
      const { error } = await supabase
        .from('document_chunks')
        .update({
          embedding: embeddings[i] as any,
        })
        .eq('id', chunk_ids[i])
        .eq('user_id', job.user_id); // Security: ensure user owns chunk

      if (error) {
        throw new Error(`Failed to update chunk embedding: ${error.message}`);
      }
    }

    console.log(`   ✅ Updated ${chunk_ids.length} chunk embeddings`);
  } else if (type === 'query') {
    // Query embeddings are stored in job result only, no DB writes needed
    console.log(`   ✅ Query embeddings stored in job result`);
  } else {
    console.warn(`   ⚠️ Unknown job type or missing document_id/chunk_ids, skipping DB write`);
  }
}

/**
 * Process a single job
 */
async function processJob(job: Job): Promise<void> {
  const startTime = Date.now();

  try {
    console.log(
      `📋 Processing job ${job.id} (type: ${job.payload.type}, attempt: ${
        job.attempts + 1
      }/3, texts: ${job.payload.texts.length})`
    );

    // 1. Call CPU embedding service
    const embeddings = await generateEmbeddings(job.payload.texts);

    if (embeddings.length !== job.payload.texts.length) {
      throw new Error(
        `Embedding count mismatch: expected ${job.payload.texts.length}, got ${embeddings.length}`
      );
    }

    // 2. Write results to database
    await writeResults(job, embeddings);

    // 3. Mark job completed
    const processingTime = Date.now() - startTime;
    await markJobCompleted(job.id, embeddings, processingTime);

    console.log(`✅ Job ${job.id} completed in ${processingTime}ms`);
  } catch (error: any) {
    // Mark job failed with retry
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`❌ Job ${job.id} failed (attempt ${job.attempts + 1}/3):`, errorMessage);

    await markJobFailed(job.id, job.attempts, errorMessage);
  }
}

/**
 * Main polling loop
 */
async function pollAndProcessJobs() {
  console.log('🚀 Embedding worker started');
  console.log(`   CPU Embedding Service: ${EMBEDDING_SERVICE_URL}`);
  console.log(`   Polling interval: 1.5s (idle), immediate (busy)`);
  console.log('');

  let consecutiveErrors = 0;
  const maxConsecutiveErrors = 5;

  while (!isShuttingDown) {
    try {
      // 1. Get next job
      const job = await getNextJob();

      if (!job) {
        // No jobs available - sleep and retry
        consecutiveErrors = 0; // Reset error counter on successful poll
        await sleep(1500);
        continue;
      }

      consecutiveErrors = 0; // Reset error counter when we get a job

      // 2. Mark as processing
      await markJobProcessing(job.id);

      // 3. Process job
      await processJob(job);

      // 4. No sleep - immediately check for next job
    } catch (error) {
      console.error('❌ Worker error:', error);
      consecutiveErrors++;

      if (consecutiveErrors >= maxConsecutiveErrors) {
        console.error(
          `❌ Too many consecutive errors (${maxConsecutiveErrors}), exiting worker`
        );
        process.exit(1);
      }

      // Backoff on error
      await sleep(5000);
    }
  }

  console.log('🛑 Worker shutdown complete');
  process.exit(0);
}

// Start worker
pollAndProcessJobs().catch((error) => {
  console.error('❌ Fatal worker error:', error);
  process.exit(1);
});
