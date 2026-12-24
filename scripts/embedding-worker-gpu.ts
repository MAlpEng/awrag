#!/usr/bin/env tsx
import { config } from 'dotenv';

// Load environment variables explicitly (dotenv/config doesn't load .env.production without NODE_ENV)
config({ path: '.env.production.local' }); // Production server
config({ path: '.env.production' }); // Production defaults
config(); // .env fallback for local dev

/**
 * GPU Embedding Worker (On-Demand)
 * Task #368 - 2026-01-15
 *
 * On-demand worker that:
 * 1. Picks 'gpu' jobs only using FOR UPDATE SKIP LOCKED
 * 2. Processes jobs using GPU embedding service (145x faster than CPU)
 * 3. No routing logic - CPU worker handles routing
 *
 * Triggered when:
 * - pendingAutoJobs ≥ 10 OR totalPendingChunks ≥ 1000 (high load)
 *
 * Usage:
 *   Development: npm run worker:embedding:gpu:dev
 *   Production: Managed by systemd (ragbox-embedding-worker-gpu.service)
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase/types';
import { sleep, markJobProcessing, processJob, type Job } from './embedding-worker-shared';
import { updateLastJobTimestamp } from './gpu-state';

// Environment validation
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// GPU service URL (REQUIRED - no fallback)
const EMBEDDING_SERVICE_URL = process.env.EMBEDDING_SERVICE_URL_GPU;

const EMBEDDING_API_KEY = process.env.EMBEDDING_API_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

if (!EMBEDDING_SERVICE_URL) {
  console.error('❌ Missing EMBEDDING_SERVICE_URL_GPU - GPU worker requires explicit GPU service URL');
  console.error('   Set EMBEDDING_SERVICE_URL_GPU in .env to GPU server address');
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
 * Get next GPU job from queue using FOR UPDATE SKIP LOCKED
 * Only selects jobs where target='gpu'
 */
async function getNextGpuJob(): Promise<Job | null> {
  try {
    const { data, error } = await supabase.rpc('get_next_embedding_job', {
      target_filter: 'gpu',
    });

    if (error) {
      console.error('❌ Error fetching next GPU job:', error);
      return null;
    }

    if (!data || (Array.isArray(data) && data.length === 0)) {
      return null;
    }

    // RPC returns array with single row
    const job = Array.isArray(data) ? data[0] : data;
    return job as Job;
  } catch (error) {
    console.error('❌ Exception in getNextGpuJob:', error);
    return null;
  }
}

/**
 * Main polling loop for GPU jobs
 * Simple, no routing logic - CPU worker handles routing
 */
async function pollAndProcessJobs() {
  console.log('🚀 GPU Embedding Worker started');
  console.log(`   GPU Service: ${EMBEDDING_SERVICE_URL}`);
  console.log(`   Picks 'gpu' jobs only (routed by CPU worker)`);
  console.log(`   Polling interval: 1.5s (idle), immediate (busy)`);
  console.log('');

  let consecutiveErrors = 0;
  const maxConsecutiveErrors = 5;

  while (!isShuttingDown) {
    try {
      // Check if GPU server is ready before polling for jobs
      const { data: gpuState } = await supabase
        .from('gpu_server_state')
        .select('status')
        .eq('id', 1)
        .single();

      if (gpuState?.status !== 'running') {
        await sleep(15000); // Check every 15s during GPU startup
        continue;
      }

      // 1. Get next GPU job (target='gpu' only)
      const job = await getNextGpuJob();

      if (!job) {
        // No GPU jobs available - sleep and retry
        consecutiveErrors = 0; // Reset error counter on successful poll
        await sleep(1500);
        continue;
      }

      consecutiveErrors = 0; // Reset error counter when we get a job

      // 2. Mark as processing
      await markJobProcessing(job.id, supabase);

      // 3. Process job using shared logic
      await processJob(job, EMBEDDING_SERVICE_URL, EMBEDDING_API_KEY, supabase);

      // 4. Update last job timestamp for auto-shutdown tracking (Task #382)
      try {
        await updateLastJobTimestamp(supabase);
      } catch (error) {
        console.error('⚠️  Warning: Failed to update last_job_at timestamp:', error);
        // Continue processing - this is not critical for job completion
      }

      // 5. No sleep - immediately check for next job
    } catch (error) {
      console.error('❌ GPU worker error:', error);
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

  console.log('🛑 GPU worker shutdown complete');
  process.exit(0);
}

// Start worker
pollAndProcessJobs().catch((error) => {
  console.error('❌ Fatal GPU worker error:', error);
  process.exit(1);
});
