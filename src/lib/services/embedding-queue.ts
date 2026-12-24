/**
 * Embedding Job Queue Service
 * Server-side only service for enqueueing embedding jobs and waiting for completion
 * Uses Postgres-backed queue with FOR UPDATE SKIP LOCKED for exactly-once processing
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

// Service role client for queue operations (bypasses RLS)
function createServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase credentials for embedding queue service');
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// Type definitions
export type EmbeddingJobType = 'summary' | 'chunks' | 'query';
export type EmbeddingJobTarget = 'cpu' | 'gpu' | 'auto';

// Discriminated union types for type-safe payloads
export type EmbeddingJobPayload =
  | {
      type: 'summary';
      texts: [string]; // Single text for summary
      document_id: string; // Required for summary jobs
      target?: EmbeddingJobTarget; // Optional - defaults to 'auto'
      metadata?: Record<string, unknown>;
    }
  | {
      type: 'chunks';
      texts?: string[]; // Optional - worker fetches from database
      chunk_ids: string[]; // Required - references to document_chunks table
      document_id: string; // Required - document these chunks belong to
      target?: EmbeddingJobTarget; // Optional - defaults to 'auto'
      metadata?: Record<string, unknown>;
    }
  | {
      type: 'query';
      texts: string[]; // Query texts
      target?: EmbeddingJobTarget; // Optional - defaults to 'auto'
      metadata?: Record<string, unknown>;
      // No IDs required for query jobs
    };

export interface EmbeddingJobResult {
  embeddings: number[][];
  processing_time_ms?: number;
  error_details?: Record<string, unknown>;
}

export interface JobStatus {
  status: 'pending' | 'processing' | 'completed' | 'failed';
  result?: EmbeddingJobResult;
  error?: string;
  attempts?: number;
  created_at?: string;
  completed_at?: string;
}

/**
 * Enqueue an embedding job (server-side only)
 * @param userId - User ID (for RLS and tracking)
 * @param payload - Job payload with type-specific requirements
 * @returns Job ID (UUID)
 */
export async function enqueueEmbeddingJob(
  userId: string,
  payload: EmbeddingJobPayload
): Promise<string> {
  // Validation
  if (!userId) {
    throw new Error('User ID is required');
  }

  // Type-specific validation
  if (payload.type === 'summary') {
    if (!payload.document_id) {
      throw new Error('Summary jobs require document_id');
    }
    if (!payload.texts || payload.texts.length !== 1) {
      throw new Error('Summary jobs must have exactly 1 text');
    }
    if (payload.texts[0].length > 10000) {
      throw new Error('Maximum text length is 10,000 characters');
    }
  } else if (payload.type === 'chunks') {
    if (!payload.chunk_ids || payload.chunk_ids.length === 0) {
      throw new Error('Chunks jobs require chunk_ids');
    }
    if (!payload.document_id) {
      throw new Error('Chunks jobs require document_id');
    }
    if (payload.chunk_ids.length > 10000) {
      throw new Error('Maximum 10,000 chunks per job');
    }
    // Backward compatibility: if texts provided, validate them
    if (payload.texts) {
      if (payload.texts.length !== payload.chunk_ids.length) {
        throw new Error(
          `Chunks job texts/chunk_ids length mismatch: ${payload.texts.length} texts vs ${payload.chunk_ids.length} chunk_ids`
        );
      }
      for (const text of payload.texts) {
        if (text.length > 10000) {
          throw new Error('Maximum text length is 10,000 characters');
        }
      }
    }
  } else if (payload.type === 'query') {
    if (!payload.texts || payload.texts.length === 0) {
      throw new Error('Query jobs require texts array');
    }
    if (payload.texts.length > 10000) {
      throw new Error('Maximum 10,000 texts per job');
    }
    for (const text of payload.texts) {
      if (text.length > 10000) {
        throw new Error('Maximum text length is 10,000 characters');
      }
    }
  }

  const supabase = createServiceRoleClient();

  const { data, error } = await supabase
    .from('embedding_jobs')
    .insert({
      user_id: userId,
      status: 'pending',
      target: payload.target || 'auto', // Default to 'auto' for dynamic routing
      payload: payload as any,
      attempts: 0,
    })
    .select('id')
    .single();

  if (error) {
    console.error('Failed to enqueue embedding job:', error);
    throw new Error(`Failed to enqueue embedding job: ${error.message}`);
  }

  if (!data) {
    throw new Error('No job ID returned from insert');
  }

  const textsCount = payload.type === 'chunks'
    ? (payload.texts?.length || payload.chunk_ids.length)
    : (payload.texts?.length || 0);

  console.log(
    `📋 Enqueued ${payload.type} embedding job ${data.id} for user ${userId} (${textsCount} texts)`
  );

  return data.id;
}

/**
 * Get job status (server-side only)
 * @param jobId - Job UUID
 * @param userId - User ID (for RLS verification)
 * @returns Job status with result if completed
 */
export async function getJobStatus(jobId: string, userId: string): Promise<JobStatus> {
  if (!jobId || !userId) {
    throw new Error('Job ID and User ID are required');
  }

  const supabase = createServiceRoleClient();

  const { data, error } = await supabase
    .from('embedding_jobs')
    .select('status, result, error_message, attempts, created_at, completed_at')
    .eq('id', jobId)
    .eq('user_id', userId)  // Security: ensure user owns this job
    .single();

  if (error) {
    console.error(`Failed to get job status for ${jobId}:`, error);
    throw new Error(`Failed to get job status: ${error.message}`);
  }

  if (!data) {
    throw new Error(`Job ${jobId} not found or access denied`);
  }

  return {
    status: data.status as JobStatus['status'],
    result: data.result as EmbeddingJobResult | undefined,
    error: data.error_message || undefined,
    attempts: data.attempts || undefined,
    created_at: data.created_at || undefined,
    completed_at: data.completed_at || undefined,
  };
}

/**
 * Wait for job completion with timeout
 * Polls every 500ms until completed/failed or timeout
 * @param jobId - Job UUID
 * @param userId - User ID (for RLS verification)
 * @param timeout - Timeout in milliseconds (default: 60000 = 60s)
 * @returns Result object with success flag and embeddings or error
 */
export async function waitForJobCompletion(
  jobId: string,
  userId: string,
  timeout: number = 60000
): Promise<{ success: boolean; result?: EmbeddingJobResult; error?: string }> {
  const startTime = Date.now();
  const pollInterval = 500; // 500ms

  while (Date.now() - startTime < timeout) {
    try {
      const status = await getJobStatus(jobId, userId);

      if (status.status === 'completed') {
        if (!status.result) {
          return {
            success: false,
            error: 'Job completed but no result found',
          };
        }
        return {
          success: true,
          result: status.result,
        };
      }

      if (status.status === 'failed') {
        return {
          success: false,
          error: status.error || 'Job failed with unknown error',
        };
      }

      // Still pending or processing - wait and retry
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    } catch (error) {
      console.error(`Error polling job ${jobId}:`, error);
      // Continue polling unless it's a critical error
      if (error instanceof Error && error.message.includes('not found')) {
        return {
          success: false,
          error: error.message,
        };
      }
      // Otherwise keep polling
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }
  }

  // Timeout reached
  return {
    success: false,
    error: `Job processing timeout after ${timeout}ms`,
  };
}

/**
 * Convenience function: Enqueue job and wait for completion
 * Combines enqueueEmbeddingJob() and waitForJobCompletion()
 * @param userId - User ID
 * @param payload - Job payload
 * @param timeout - Timeout in milliseconds (default: 60000)
 * @returns Embeddings array or throws error
 */
export async function enqueueAndWait(
  userId: string,
  payload: EmbeddingJobPayload,
  timeout?: number
): Promise<number[][]> {
  const jobId = await enqueueEmbeddingJob(userId, payload);
  const result = await waitForJobCompletion(jobId, userId, timeout);

  if (!result.success) {
    throw new Error(result.error || 'Job failed');
  }

  if (!result.result?.embeddings) {
    throw new Error('No embeddings in job result');
  }

  return result.result.embeddings;
}
