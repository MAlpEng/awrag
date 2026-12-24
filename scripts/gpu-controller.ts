#!/usr/bin/env tsx
import { config } from 'dotenv';

// Load environment variables
config({ path: '.env.production.local' });
config({ path: '.env.production' });
config();

/**
 * Schalter (Karte t_16ad561c): Ohne GPU tut dieser Prozess nichts.
 *
 * Der Controller ist der EINZIGE Ort, der die UpCloud-API ruft (start/stop
 * eines kostenpflichtigen GPU-Servers). Auf Hosts ohne GPU muss er deshalb vor
 * dem ersten API-Aufruf aussteigen - nicht erst, wenn der Startversuch
 * scheitert. Default ist false: eine fehlende Variable heisst "keine GPU".
 *
 * Wird true gesetzt, verhaelt sich der Controller wie vorher (Last ≥1000
 * Chunks startet den Server, Idle stoppt ihn). Der Code bleibt also vollstaendig
 * erhalten; nur der Schalter entscheidet.
 */
const GPU_ENABLED = /^(1|true|yes|on)$/i.test((process.env.GPU_ENABLED ?? '').trim());

if (!GPU_ENABLED) {
  console.log('⏸  GPU disabled, exiting (GPU_ENABLED=false) - no UpCloud call, no GPU server started.');
  process.exit(0);
}

/**
 * GPU Server Auto-Startup/Shutdown Controller
 * Task #382 - 2026-01-19
 * Updated: CPU fallback + retry cooldown
 *
 * Master orchestrator that manages GPU server lifecycle:
 * - Auto-starts GPU server when needed (≥1000 chunks in queue)
 * - Auto-shuts down after 50 min runtime + 10 min idle
 * - Falls back to CPU if GPU start fails (NO_AVAILABLE_GPUS, timeout, auth)
 * - 10-minute cooldown between GPU start retries
 *
 * Design: Simple watchdog pattern with 15-second polling
 * State: Database-backed with atomic transactions
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase/types';
import {
  loadGpuState,
  updateGpuState,
  shouldShutdown,
  getServerRuntime,
  getIdleTime,
  formatTime,
} from './gpu-state';
import {
  startGpuServer,
  stopGpuServer,
  waitForServerReady,
  waitForServerStopped,
} from './upcloud-api';

// Environment validation
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

// Supabase client with service role
const supabase = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Graceful shutdown handling
let isShuttingDown = false;

process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, shutting down controller...');
  isShuttingDown = true;
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received, shutting down controller...');
  isShuttingDown = true;
});

/**
 * Health check for GPU embedding service
 * Polls the /health endpoint until service is ready
 */
async function waitForEmbeddingServiceReady(): Promise<void> {
  const GPU_EMBEDDING_SERVICE_URL = 'http://10.6.13.184:8000';
  const EMBEDDING_API_KEY = process.env.EMBEDDING_API_KEY;
  const POLL_INTERVAL = 5000; // 5 seconds
  const MAX_WAIT_TIME = 120000; // 2 minutes
  const MAX_ATTEMPTS = Math.floor(MAX_WAIT_TIME / POLL_INTERVAL);

  console.log(`   Polling ${GPU_EMBEDDING_SERVICE_URL}/health every 5s (max 2 minutes)...`);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(`${GPU_EMBEDDING_SERVICE_URL}/health`, {
        method: 'GET',
        headers: { 'Authorization': `Bearer ${EMBEDDING_API_KEY}` },
        signal: AbortSignal.timeout(3000),
      });

      if (response.ok) {
        const health = await response.json();
        if (health.status === 'healthy' && health.model_loaded) {
          console.log(`   ✅ Embedding service ready (attempt ${attempt}/${MAX_ATTEMPTS})`);
          return;
        }
        console.log(`   ⏳ Service responding but model not loaded (attempt ${attempt}/${MAX_ATTEMPTS})`);
      } else {
        console.log(`   ⏳ Service not ready - HTTP ${response.status} (attempt ${attempt}/${MAX_ATTEMPTS})`);
      }
    } catch (error: any) {
      if (attempt % 6 === 0) {
        console.log(`   ⏳ Waiting for service warmup... (${attempt * 5}s elapsed)`);
      }
    }

    if (attempt < MAX_ATTEMPTS) {
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL));
    }
  }

  throw new Error(
    `Embedding service did not become ready within ${MAX_WAIT_TIME / 1000}s. ` +
    `Check GPU server logs for embedding service startup issues.`
  );
}

/**
 * Fallback: re-route all pending/failed GPU jobs to CPU
 * Called when GPU start sequence fails for any reason
 */
async function fallbackJobsToCpu(): Promise<void> {
  console.log('⚠️  GPU unavailable - falling back to CPU for all pending GPU jobs...');
  try {
    const { data, error: rerouteError } = await supabase
      .from('embedding_jobs')
      .update({ target: 'cpu' })
      .eq('target', 'gpu')
      .in('status', ['pending', 'failed'])  // ✅ .in() not .or() for same-column multi-value
      .select('id');

    if (rerouteError) throw rerouteError;
    console.log(`✅ Fallback: Re-routed ${data?.length ?? 0} GPU jobs to CPU`);
  } catch (fallbackError) {
    console.error('❌ Failed to re-route GPU jobs to CPU:', fallbackError);
  }
}

/**
 * Start GPU server sequence (API-Only)
 * 1. Update state to 'starting'
 * 2. Call UpCloud API to start server
 * 3. Wait for server to be ready
 * 4. Wait for embedding service to warm up
 * 5. Update state to 'running'
 */
async function startSequence(): Promise<void> {
  // Zweite Sperre direkt vor dem ersten UpCloud-Aufruf: auch wenn der Startcheck
  // oben spaeter verschoben wird, darf ohne GPU_ENABLED kein Server starten.
  if (!GPU_ENABLED) {
    console.log('⏸  GPU_ENABLED=false - refusing to start a GPU server, no UpCloud call.');
    return;
  }

  console.log('\n🚀 GPU SERVER START SEQUENCE');
  console.log('=====================================');

  try {
    console.log('📝 Step 1: Updating state to "starting"...');
    await updateGpuState(supabase, {
      status: 'starting',
      started_at: new Date().toISOString(),
    });

    console.log('☁️  Step 2: Calling UpCloud API to start server...');
    await startGpuServer();

    console.log('⏳ Step 3: Waiting for server to reach "started" state...');
    await waitForServerReady();

    console.log('⏳ Step 4: Waiting for GPU embedding service to warm up...');
    console.log('   Note: Service loads sentence-transformers model (~60-90s)');
    await waitForEmbeddingServiceReady();

    console.log('📝 Step 5: Updating state to "running"...');
    await updateGpuState(supabase, {
      status: 'running',
      last_job_at: new Date().toISOString(),
      gpu_needed: false,
    });

    console.log('✅ GPU SERVER IS RUNNING');
    console.log('=====================================\n');
  } catch (error) {
    console.error('❌ Start sequence failed:', error);

    // Reset state to stopped
    try {
      await updateGpuState(supabase, {
        status: 'stopped',
        gpu_needed: false,
      });
    } catch (updateError) {
      console.error('❌ Failed to reset state after error:', updateError);
    }

    // Re-route GPU jobs to CPU so they are not stuck
    await fallbackJobsToCpu();

    throw error; // Re-throw so controlLoop records lastStartFailedAt
  }
}

/**
 * Shutdown GPU server sequence (API-Only)
 */
async function shutdownSequence(): Promise<void> {
  console.log('\n🛑 GPU SERVER SHUTDOWN SEQUENCE');
  console.log('=====================================');

  try {
    console.log('📝 Step 1: Updating state to "stopping"...');
    await updateGpuState(supabase, { status: 'stopping' });

    console.log('☁️  Step 2: Calling UpCloud API to stop server (soft shutdown)...');
    console.log('   Note: systemd will gracefully stop GPU worker before shutdown');
    await stopGpuServer();

    console.log('⏳ Step 3: Waiting for server to reach "stopped" state...');
    await waitForServerStopped();

    console.log('📝 Step 4: Updating state to "stopped"...');
    await updateGpuState(supabase, {
      status: 'stopped',
      started_at: null,
      last_job_at: null,
    });

    console.log('✅ GPU SERVER IS STOPPED');
    console.log('=====================================\n');
  } catch (error) {
    console.error('❌ Shutdown sequence failed:', error);
    try {
      await updateGpuState(supabase, {
        status: 'stopped',
        started_at: null,
        last_job_at: null,
      });
    } catch (updateError) {
      console.error('❌ Failed to reset state after error:', updateError);
    }
    throw error;
  }
}

/**
 * Check shutdown conditions and trigger shutdown if needed
 */
async function checkShutdownConditions(): Promise<void> {
  const state = await loadGpuState(supabase);

  if (state.status !== 'running') return;

  const runtime = getServerRuntime(state);
  const idle = getIdleTime(state);

  const logInterval = 5 * 60 * 1000;
  const shouldLog = runtime % logInterval < 15000;

  if (shouldLog) {
    console.log(`📊 Status: runtime=${formatTime(runtime)}, idle=${formatTime(idle)}`);
  }

  if (shouldShutdown(state)) {
    console.log(`⚠️  Shutdown conditions met: runtime=${formatTime(runtime)}, idle=${formatTime(idle)}`);
    await shutdownSequence();
  }
}

/**
 * Main control loop
 * Polls every 15 seconds and manages GPU server lifecycle
 */
async function controlLoop(): Promise<void> {
  console.log('🚀 GPU Controller started (API-Only)');
  console.log(`   Polling interval: 15 seconds`);
  console.log(`   Auto-start: When GPU needed (≥100 chunks in queue)`);
  console.log(`   Auto-shutdown: Runtime ≥50min + Idle ≥10min`);
  console.log(`   CPU fallback: On GPU start failure (capacity, timeout, auth)`);
  console.log(`   Retry cooldown: 10 minutes after failed start`);
  console.log('');

  let consecutiveErrors = 0;
  const maxConsecutiveErrors = 5;
  let lastStartFailedAt: number | null = null;
  const START_RETRY_COOLDOWN = 10 * 60 * 1000; // 10 minutes

  while (!isShuttingDown) {
    try {
      const state = await loadGpuState(supabase);

      if (state.status === 'stopped' && state.gpu_needed) {
        const now = Date.now();
        if (lastStartFailedAt && (now - lastStartFailedAt) < START_RETRY_COOLDOWN) {
          const waitSec = Math.round((START_RETRY_COOLDOWN - (now - lastStartFailedAt)) / 1000);
          console.log(`⏳ GPU start failed recently, cooling down (${waitSec}s remaining) - CPU handling jobs`);
        } else {
          console.log('🎯 GPU needed flag detected, starting GPU server...');
          try {
            await startSequence();
            lastStartFailedAt = null; // Reset on success
            consecutiveErrors = 0;
          } catch (startError) {
            lastStartFailedAt = Date.now(); // Record failure for cooldown
            console.log(`⏳ GPU start failed, will retry after ${START_RETRY_COOLDOWN / 60000}min cooldown`);
            // Do NOT re-throw — GPU unavailability is not a fatal controller error
          }
        }

      } else if (state.status === 'running') {
        await checkShutdownConditions();
        consecutiveErrors = 0;

      } else if (state.status === 'starting' || state.status === 'stopping') {
        console.log(`⏳ Server in transitional state: ${state.status}`);
      }

      await new Promise(resolve => setTimeout(resolve, 15000));
    } catch (error) {
      // Only real unexpected errors reach here (DB failures, etc.)
      console.error('❌ Controller error:', error);
      consecutiveErrors++;

      if (consecutiveErrors >= maxConsecutiveErrors) {
        console.error(`❌ Too many consecutive errors (${maxConsecutiveErrors}), exiting controller`);
        process.exit(1);
      }

      await new Promise(resolve => setTimeout(resolve, 30000));
    }
  }

  console.log('🛑 Controller shutdown complete');
  process.exit(0);
}

// Start controller
controlLoop().catch(error => {
  console.error('❌ Fatal controller error:', error);
  process.exit(1);
});
