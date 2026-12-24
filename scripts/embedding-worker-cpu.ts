#!/usr/bin/env tsx
import { config } from 'dotenv';

// Load environment variables explicitly (dotenv/config doesn't load .env.production without NODE_ENV)
config({ path: '.env.production.local' }); // Production server
config({ path: '.env.production' }); // Production defaults
config(); // .env fallback for local dev

/**
 * CPU Embedding Worker with Backlog-Based Routing
 * Task #368 - 2026-01-15
 * Task #373 - 2026-01-17 (Waiting Room Logic)
 *
 * Always-on worker that:
 * 1. Checks queue backlog and routes 'auto' jobs to 'cpu' or 'gpu'
 * 2. Picks 'cpu' jobs only using FOR UPDATE SKIP LOCKED
 * 3. Processes jobs using CPU embedding service
 *
 * Routing Policy ("Waiting Room Logic"):
 * - Counts ALL pending jobs (auto, cpu, gpu) for full queue visibility
 * - GPU_ENABLED false (Default): es wird NIE auf 'gpu' geroutet, unabhaengig
 *   vom Rueckstand (Schalter, Karte t_16ad561c)
 * - CPU: totalPendingChunks < 1000 (waiting room not crowded)
 * - GPU: totalPendingChunks ≥ 1000 (waiting room crowded, send to fast doctor)
 *        aber nur, wenn der GPU-Server laut gpu_server_state wirklich laeuft
 *        und GPU_ENABLED true ist
 * - Ohne GPU-Server werden liegengebliebene target='gpu'-Jobs auf cpu
 *   zurueckgeholt (Rueckfall statt Sackgasse, Karte t_484f854c)
 *
 * Usage:
 *   Development: npm run worker:embedding:cpu:dev
 *   Production: Managed by systemd (ragbox-embedding-worker-cpu.service)
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase/types';
import { sleep, markJobProcessing, processJob, type Job } from './embedding-worker-shared';
import { getQueueSnapshot, chooseTarget, getRoutingSummary, isGpuEnabled } from './routing';
import { signalGpuNeeded } from './gpu-state';

// Environment validation
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// CPU service URL with fallback for backwards compatibility
const EMBEDDING_SERVICE_URL =
  process.env.EMBEDDING_SERVICE_URL_CPU ||
  process.env.EMBEDDING_SERVICE_URL ||
  'http://127.0.0.1:8000';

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
 * Get next CPU job from queue using FOR UPDATE SKIP LOCKED
 * Only selects jobs where target='cpu'
 */
async function getNextCpuJob(): Promise<Job | null> {
  try {
    const { data, error } = await supabase.rpc('get_next_embedding_job', {
      target_filter: 'cpu',
    });

    if (error) {
      console.error('❌ Error fetching next CPU job:', error);
      return null;
    }

    if (!data || (Array.isArray(data) && data.length === 0)) {
      return null;
    }

    // RPC returns array with single row
    const job = Array.isArray(data) ? data[0] : data;
    return job as Job;
  } catch (error) {
    console.error('❌ Exception in getNextCpuJob:', error);
    return null;
  }
}

/**
 * Jobs zurueckholen, die auf einer GPU liegen, die es nicht gibt
 *
 * Karte t_484f854c: `target='gpu'` heisst "nur der GPU-Worker darf das
 * abholen". Laeuft kein GPU-Server (kein Controller, kein GPU-Worker), sieht
 * der CPU-Worker diese Jobs nie wieder - das Dokument bleibt auf 'processing'
 * mit `embedding is null` und ist in keiner Suche. Ohne GPU-Server gibt es
 * keine GPU-Kapazitaet, also gehoeren die Jobs auf die Maschine, die laeuft.
 *
 * Idempotent: nur pending Jobs mit target='gpu'; nach dem ersten Lauf gibt es
 * keine solchen Zeilen mehr.
 */
async function reclaimGpuJobs(): Promise<void> {
  try {
    const { data, error } = await supabase
      .from('embedding_jobs')
      .update({ target: 'cpu' })
      .eq('status', 'pending')
      .eq('target', 'gpu')
      .select('id');

    if (error) {
      console.error('❌ Error reclaiming GPU jobs:', error);
      return;
    }

    if (data && data.length > 0) {
      console.log(
        `♻️  GPU-Server nicht verfügbar – ${data.length} pending Jobs von gpu auf cpu zurückgeholt`
      );
    }

    // Flag zurücksetzen: es gibt niemanden, der es abarbeitet (kein Controller)
    const { error: flagError } = await supabase
      .from('gpu_server_state')
      .update({ gpu_needed: false, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .eq('gpu_needed', true);

    if (flagError) {
      console.error('⚠️  Warning: Failed to reset gpu_needed:', flagError);
    }
  } catch (error) {
    console.error('❌ Exception in reclaimGpuJobs:', error);
  }
}

/**
 * Apply routing logic to update 'auto' jobs based on queue snapshot
 * Routes jobs to 'cpu' or 'gpu' based on current backlog AND GPU availability
 */
async function applyRouting(): Promise<void> {
  try {
    // Get queue snapshot (includes gpu_server_state.status)
    const snapshot = await getQueueSnapshot(supabase);

    // Ohne laufenden GPU-Server ist target='gpu' eine Sackgasse: erst die
    // liegengebliebenen Jobs zurueckholen, dann neu routen.
    if (!snapshot.gpuAvailable) {
      await reclaimGpuJobs();
    }

    // No auto jobs to route
    if (snapshot.pendingAutoJobs === 0) {
      return;
    }

    // Choose target based on backlog
    const target = chooseTarget(snapshot);

    if (target === 'gpu') {
      // High load: Route ALL auto jobs to GPU (aggressive batching)
      const { error } = await supabase
        .from('embedding_jobs')
        .update({ target: 'gpu' })
        .eq('status', 'pending')
        .eq('target', 'auto');

      if (error) {
        console.error('❌ Error routing auto jobs to GPU:', error);
        return;
      }

      console.log(
        `🔀 Routed ${snapshot.pendingAutoJobs} auto jobs to GPU (high load: ${snapshot.totalPendingChunks} chunks)`
      );

      // Signal GPU controller that GPU jobs are waiting (Task #382)
      try {
        await signalGpuNeeded(supabase);
      } catch (error) {
        console.error('⚠️  Warning: Failed to signal GPU needed:', error);
        // Continue - GPU controller will pick up jobs anyway
      }
    } else {
      // CPU: keine GPU (Schalter aus) ODER niedrige Last (fairness, CPU nicht aushungern)
      const { error } = await supabase
        .from('embedding_jobs')
        .update({ target: 'cpu' })
        .eq('status', 'pending')
        .eq('target', 'auto')
        .limit(1);

      if (error) {
        console.error('❌ Error routing auto job to CPU:', error);
        return;
      }

      // Only log if we actually routed a job (silent if no jobs)
      if (snapshot.pendingAutoJobs > 0) {
        // Der Grund gehoert in die Zeile: bei GPU_ENABLED=false ist die Last
        // egal, "low load" waere dann eine Falschaussage (z. B. bei 2467 Chunks).
        const reason = snapshot.gpuEnabled
          ? `low load: ${snapshot.totalPendingChunks} chunks`
          : `GPU_ENABLED=false, backlog irrelevant: ${snapshot.totalPendingChunks} chunks`;
        console.log(`🔀 Routed 1 auto job to CPU (${reason})`);
      }
    }
  } catch (error) {
    console.error('❌ Exception in applyRouting:', error);
    // Continue without routing - CPU will pick up 'cpu' jobs anyway
  }
}

/**
 * Watchdog gegen Karteileichen (Karte t_9fec4a66)
 *
 * Ein Ausfall des Embedding-Service (Neustart, 60-90 s Modell-Laden) verbrennt
 * die drei Versuche eines Jobs in ~30 s; er endet als `failed` mit attempts=3
 * und wird vom Retry-Index (`attempts < 3`) nie wieder abgeholt. Dasselbe
 * passiert, wenn der Worker mitten im Lauf stirbt: der Job bleibt auf
 * `processing`. In beiden Faellen steht das Dokument mit vorhandenen Chunks und
 * `embedding is null` dauerhaft auf `processing` und ist in keiner Suche.
 *
 * Die Datenbankfunktion `requeue_stuck_document_embeddings` findet genau diese
 * Dokumente und reiht die fehlenden Embeddings neu ein (idempotent: nur ohne
 * lebenden Job und nur nach `EMBEDDING_WATCHDOG_MIN_AGE_SECONDS` ohne
 * Job-Aktivitaet, max. 5 Watchdog-Laeufe je Dokument). Der Watchdog ist die
 * EINZIGE Selbstheilung; an der Retry-Policy der Jobs wurde nichts geaendert.
 *
 * Intervalle per Env: EMBEDDING_WATCHDOG_INTERVAL_SECONDS (Default 60),
 * EMBEDDING_WATCHDOG_MIN_AGE_SECONDS (Default 300), 0 = Watchdog aus.
 */
const WATCHDOG_INTERVAL_MS =
  Number(process.env.EMBEDDING_WATCHDOG_INTERVAL_SECONDS ?? 60) * 1000;
const WATCHDOG_MIN_AGE_SECONDS = Number(
  process.env.EMBEDDING_WATCHDOG_MIN_AGE_SECONDS ?? 300
);
let lastWatchdogRun = 0;

async function runWatchdog(force = false): Promise<void> {
  if (WATCHDOG_INTERVAL_MS <= 0) return;
  if (!force && Date.now() - lastWatchdogRun < WATCHDOG_INTERVAL_MS) return;
  lastWatchdogRun = Date.now();

  try {
    const { data, error } = await supabase.rpc('requeue_stuck_document_embeddings', {
      p_min_age_seconds: WATCHDOG_MIN_AGE_SECONDS,
      p_max_requeues: 5,
    });

    if (error) {
      console.error('❌ Watchdog requeue_stuck_document_embeddings:', error.message);
      return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    const killed = Number(row?.stuck_processing_jobs_killed ?? 0);
    const chunks = Number(row?.chunks_jobs_created ?? 0);
    const summaries = Number(row?.summary_jobs_created ?? 0);

    // Stille im Normalfall: nur melden, wenn der Watchdog eingegriffen hat.
    if (killed > 0 || chunks > 0 || summaries > 0) {
      console.log(
        `🩺 Embedding-Watchdog: ${killed} haengende Jobs beendet, ` +
          `${chunks} Chunks-Jobs + ${summaries} Summary-Jobs neu eingereiht ` +
          `(min_age ${WATCHDOG_MIN_AGE_SECONDS}s)`
      );
    }
  } catch (error) {
    console.error('❌ Exception in runWatchdog:', error);
  }
}

/**
 * Main polling loop with routing and job processing
 */
async function pollAndProcessJobs() {
  const gpuEnabled = isGpuEnabled();

  console.log('🚀 CPU Embedding Worker started (with Waiting Room routing)');
  console.log(`   CPU Service: ${EMBEDDING_SERVICE_URL}`);
  console.log(`   Routing policy: Counts ALL pending jobs (waiting room visibility)`);
  if (!gpuEnabled) {
    console.log(`   GPU: disabled (GPU_ENABLED=false) - never routing to target='gpu'`);
    // Einmalig beim Start: Jobs, die vor dem Deploy auf 'gpu' geschrieben
    // wurden, gehoeren auf die Maschine, die laeuft. Danach kann kein Job
    // mehr dorthin gelangen (chooseTarget gibt immer 'cpu').
    await reclaimGpuJobs();
  } else {
    console.log(`   GPU: enabled (GPU_ENABLED=true)`);
    console.log(`   - CPU: <1000 total chunks (waiting room not crowded)`);
    console.log(`   - GPU: ≥1000 total chunks (waiting room crowded → fast doctor)`);
  }
  console.log(`   Polling interval: 1.5s (idle), immediate (busy)`);
  console.log(
    WATCHDOG_INTERVAL_MS > 0
      ? `   Watchdog: alle ${WATCHDOG_INTERVAL_MS / 1000}s, min_age ${WATCHDOG_MIN_AGE_SECONDS}s (stuck document embeddings)`
      : '   Watchdog: aus (EMBEDDING_WATCHDOG_INTERVAL_SECONDS=0)'
  );
  console.log('');

  let consecutiveErrors = 0;
  const maxConsecutiveErrors = 5;

  while (!isShuttingDown) {
    try {
      // 1. Apply routing to 'auto' jobs based on queue snapshot
      await applyRouting();

      // 1b. Karteileichen einsammeln (Dokumente auf 'processing' ohne Vektoren)
      await runWatchdog();

      // 2. Get next CPU job (target='cpu' only)
      const job = await getNextCpuJob();

      if (!job) {
        // No CPU jobs available - sleep and retry
        consecutiveErrors = 0; // Reset error counter on successful poll
        await sleep(1500);
        continue;
      }

      consecutiveErrors = 0; // Reset error counter when we get a job

      // 3. Mark as processing
      await markJobProcessing(job.id, supabase);

      // 4. Process job using shared logic
      await processJob(job, EMBEDDING_SERVICE_URL, EMBEDDING_API_KEY, supabase);

      // 5. No sleep - immediately check for next job
    } catch (error) {
      console.error('❌ CPU worker error:', error);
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

  console.log('🛑 CPU worker shutdown complete');
  process.exit(0);
}

// Start worker
pollAndProcessJobs().catch((error) => {
  console.error('❌ Fatal CPU worker error:', error);
  process.exit(1);
});
