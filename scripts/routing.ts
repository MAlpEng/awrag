/**
 * Routing Logic for CPU/GPU Embedding Workers
 * Task #368 - 2026-01-15
 * Task #373 - 2026-01-17 (Waiting Room Logic)
 *
 * Simple backlog-based routing that decides whether to use CPU or GPU
 * based on current queue depth and chunk count.
 *
 * Design Philosophy ("Waiting Room" Analogy):
 * - Two doctors (CPU/GPU) with one waiting room (pending jobs queue)
 * - CPU: Always-on slow doctor for low load (<1000 chunks in waiting room)
 * - GPU: On-demand fast doctor (145x) for high load (≥1000 chunks in waiting room)
 * - Router sees ALL patients in waiting room (all pending jobs, any target)
 * - Ignores patients being treated (processing jobs - can't redirect)
 *
 * Routing Policy:
 * - CPU: totalPendingChunks < 1000 (low load)
 * - GPU: totalPendingChunks ≥ 1000 (high load)
 * - Simple thresholds, no complex algorithms
 * - Query optimization to avoid Postgres load
 */

import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Queue snapshot with counts by target and chunk totals
 * Task #373: "Waiting Room Logic" - counts ALL pending jobs for visibility
 */
export interface QueueSnapshot {
  pendingAutoJobs: number;    // Count of target='auto' + status='pending'
  pendingCpuJobs: number;     // Count of target='cpu' + status='pending'
  pendingGpuJobs: number;     // Count of target='gpu' + status='pending'
  totalPendingChunks: number; // Sum of payload.texts.length for ALL pending jobs (waiting room total)
  gpuAvailable: boolean;      // Ist der GPU-Server laut gpu_server_state wirklich 'running'?
  gpuEnabled: boolean;        // Schalter GPU_ENABLED: gibt es ueberhaupt eine GPU-Kapazitaet?
}

/**
 * Ist GPU-Nutzung eingeschaltet? (`GPU_ENABLED`, Default **false** = keine GPU)
 *
 * Karte t_16ad561c: Es gibt Hosts ohne GPU. Dort ist jedes Routing auf 'gpu'
 * eine Sackgasse (der CPU-Worker filtert hart auf target='cpu') und der
 * Controller kann einen kostenpflichtigen UpCloud-Server hochziehen. Der
 * Schalter entscheidet, nicht die Last: ohne GPU bleibt der Code liegen, aber
 * kein Job und kein API-Aufruf geht dorthin.
 *
 * Gelesen wird nur `process.env` (die Worker laden `.env.production.local`
 * beim Start per dotenv). Unbekannte/leere Werte zaehlen als false.
 */
export function isGpuEnabled(): boolean {
  const raw = (process.env.GPU_ENABLED ?? '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

/**
 * Ist der GPU-Server tatsaechlich verfuegbar?
 *
 * Nur ein Status 'running' zaehlt: den setzt ausschliesslich der Controller
 * (scripts/gpu-controller.ts), und zwar erst NACH dem Health-Check des
 * Embedding-Service. Ein Job mit target='gpu' kann nur abgeholt werden, wenn
 * ein GPU-Worker laeuft. Ohne Controller laeuft keiner -> Routing auf 'gpu'
 * ist dann eine Sackgasse (Karte t_484f854c: 89 Jobs lagen 5 Monate still).
 *
 * Default bei Fehler: false (CPU kann immer abholen).
 */
export async function isGpuAvailable(supabase: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('gpu_server_state')
      .select('status')
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) return false;
    return data.status === 'running';
  } catch (error) {
    console.error('Error reading gpu_server_state:', error);
    return false;
  }
}

/**
 * Get snapshot of current queue state
 * Task #373: Counts ALL pending jobs (waiting room visibility)
 * Uses indexes, avoids JSONB aggregations (counting in JS, not SQL)
 * Typical query time: <10ms for 0-1000 pending jobs
 *
 * @param supabase - Supabase client (service role)
 * @returns Queue snapshot with counts
 */
export async function getQueueSnapshot(supabase: SupabaseClient): Promise<QueueSnapshot> {
  const gpuEnabled = isGpuEnabled();
  try {
    // Query 1: Get all pending jobs with target
    // Uses idx_embedding_jobs_target_status index
    const { data: pendingJobs, error: countError } = await supabase
      .from('embedding_jobs')
      .select('target')
      .eq('status', 'pending');

    if (countError) {
      console.error('Error fetching pending jobs count:', countError);
      // Return safe defaults on error (route to CPU)
      return { pendingAutoJobs: 0, pendingCpuJobs: 0, pendingGpuJobs: 0, totalPendingChunks: 0, gpuAvailable: false, gpuEnabled };
    }

    // Count by target (in JavaScript, not SQL)
    const pendingAutoJobs = pendingJobs?.filter(j => j.target === 'auto').length || 0;
    const pendingCpuJobs = pendingJobs?.filter(j => j.target === 'cpu').length || 0;
    const pendingGpuJobs = pendingJobs?.filter(j => j.target === 'gpu').length || 0;

    // Query 2: Get payloads for ALL pending jobs to count chunks (Task #373: Waiting Room Logic)
    // Counts all pending jobs regardless of target (auto, cpu, gpu) - gives "waiting room" visibility
    const { data: pendingJobsWithPayload, error: chunksError } = await supabase
      .from('embedding_jobs')
      .select('payload')
      .eq('status', 'pending');
      // No .eq('target', 'auto') filter - we want to see ALL jobs in the waiting room!

    if (chunksError) {
      console.error('Error fetching pending jobs for chunk count:', chunksError);
      // Continue with counts, default chunks to 0
    }

    // Sum chunk counts for ALL pending jobs (in JavaScript, not SQL JSONB aggregation)
    // Count both 'texts' (summary jobs) and 'chunk_ids' (chunks jobs)
    const totalPendingChunks = pendingJobsWithPayload?.reduce((sum, job) => {
      const textsLength = job.payload?.texts?.length || 0;
      const chunkIdsLength = job.payload?.chunk_ids?.length || 0;
      return sum + textsLength + chunkIdsLength;
    }, 0) || 0;

    return {
      pendingAutoJobs,
      pendingCpuJobs,
      pendingGpuJobs,
      totalPendingChunks,
      // Ohne GPU gibt es keine GPU-Kapazitaet: der gespeicherte Status ist dann
      // bedeutungslos (Altstand kann noch 'running' sagen) und wuerde Jobs auf
      // eine tote Kapazitaet routen.
      gpuAvailable: gpuEnabled ? await isGpuAvailable(supabase) : false,
      gpuEnabled,
    };
  } catch (error) {
    console.error('Unexpected error in getQueueSnapshot:', error);
    // Return safe defaults (route to CPU on errors)
    return { pendingAutoJobs: 0, pendingCpuJobs: 0, pendingGpuJobs: 0, totalPendingChunks: 0, gpuAvailable: false, gpuEnabled };
  }
}

/**
 * Choose target for new jobs based on queue snapshot
 * Task #373: Simplified "Waiting Room Logic"
 *
 * Policy:
 * - `GPU_ENABLED` false (Default): immer 'cpu', unabhaengig vom Rueckstand
 * - CPU: totalPendingChunks < 1000 (low load, waiting room not crowded)
 * - GPU: totalPendingChunks ≥ 1000 (high load, waiting room crowded) **und** GPU-Server laeuft
 *
 * Rueckfall-Regel (Karte t_484f854c): Ist der GPU-Server nicht erreichbar
 * (`gpu_server_state.status != 'running'`), wird NICHT auf GPU geroutet. Sonst
 * landet ein Job auf einer Kapazitaet, die niemand abholt: der GPU-Worker laeuft
 * nur auf dem GPU-Server, der CPU-Worker filtert hart auf target='cpu'.
 *
 * Schalter-Regel (Karte t_16ad561c): ohne GPU (`GPU_ENABLED` nicht gesetzt)
 * gibt es keine Kapazitaet, also auch keinen Grund, bei Last umzurouten. Der
 * Rueckstand darf beliebig hoch sein - der Job bleibt auf 'cpu' und wird
 * abgearbeitet, statt zwischen gpu und cpu hin- und hergeschrieben zu werden.
 *
 * Rationale:
 * - CPU handles ~80ms single queries efficiently (always-on, no spin-up cost)
 * - GPU worth spin-up cost when ≥1000 chunks waiting (145x faster, justifies hourly billing)
 * - totalPendingChunks now counts ALL pending jobs (auto, cpu, gpu) for full "waiting room" visibility
 * - When waiting room is crowded (≥1000 chunks), send new patients to fast doctor (GPU)
 *
 * @param snapshot - Queue snapshot
 * @returns 'cpu' or 'gpu'
 */
export function chooseTarget(snapshot: QueueSnapshot): 'cpu' | 'gpu' {
  // Ohne GPU gibt es nichts zu entscheiden (Default-Pfad auf diesem Host).
  if (!snapshot.gpuEnabled) return 'cpu';

  const isLowLoad = snapshot.totalPendingChunks < 1000;
  const gpuUsable = snapshot.gpuAvailable === true;

  return isLowLoad || !gpuUsable ? 'cpu' : 'gpu';
}

/**
 * Get routing decision summary for logging
 * @param snapshot - Queue snapshot
 * @returns Human-readable routing summary
 */
export function getRoutingSummary(snapshot: QueueSnapshot): string {
  const target = chooseTarget(snapshot);
  const gpu = !snapshot.gpuEnabled
    ? 'gpu disabled (GPU_ENABLED=false)'
    : snapshot.gpuAvailable
      ? 'gpu available'
      : 'gpu unavailable (cpu fallback)';
  return `Routing to ${target.toUpperCase()}: ${snapshot.pendingAutoJobs} auto jobs, ${snapshot.totalPendingChunks} chunks (cpu: ${snapshot.pendingCpuJobs}, gpu: ${snapshot.pendingGpuJobs}, ${gpu})`;
}
