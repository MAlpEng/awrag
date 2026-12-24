/**
 * GPU Server State Management Utilities
 * Task #382 - 2026-01-19
 *
 * Database-backed state management for GPU server lifecycle tracking.
 * Uses single-row table with atomic updates via Postgres transactions.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase/types';

/**
 * GPU server state interface
 */
export interface GpuServerState {
  id: number;
  status: 'stopped' | 'starting' | 'running' | 'stopping';
  started_at: string | null; // ISO timestamp
  last_job_at: string | null; // ISO timestamp
  gpu_needed: boolean;
  updated_at: string; // ISO timestamp
}

/**
 * Partial state updates
 */
export interface GpuStateUpdate {
  status?: 'stopped' | 'starting' | 'running' | 'stopping';
  started_at?: string | null;
  last_job_at?: string | null;
  gpu_needed?: boolean;
}

/**
 * Load current GPU server state from database
 * @param supabase Supabase client with service role
 * @returns Current state
 */
export async function loadGpuState(
  supabase: SupabaseClient<Database>
): Promise<GpuServerState> {
  const { data, error } = await supabase
    .from('gpu_server_state')
    .select('*')
    .single();

  if (error) {
    throw new Error(`Failed to load GPU state: ${error.message}`);
  }

  if (!data) {
    throw new Error('GPU state not found in database');
  }

  return data as GpuServerState;
}

/**
 * Update GPU server state in database
 * @param supabase Supabase client with service role
 * @param updates Partial state updates
 */
export async function updateGpuState(
  supabase: SupabaseClient<Database>,
  updates: GpuStateUpdate
): Promise<void> {
  const { error } = await supabase
    .from('gpu_server_state')
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1); // Single-row table

  if (error) {
    throw new Error(`Failed to update GPU state: ${error.message}`);
  }
}

/**
 * Get GPU server runtime in milliseconds
 * @param state Current GPU state
 * @returns Runtime in milliseconds, or 0 if not running
 */
export function getServerRuntime(state: GpuServerState): number {
  if (!state.started_at || state.status !== 'running') {
    return 0;
  }

  const startTime = new Date(state.started_at).getTime();
  const now = Date.now();
  return now - startTime;
}

/**
 * Get GPU server idle time in milliseconds
 * @param state Current GPU state
 * @returns Idle time in milliseconds, or 0 if no jobs processed yet
 */
export function getIdleTime(state: GpuServerState): number {
  if (!state.last_job_at || state.status !== 'running') {
    return 0;
  }

  const lastJobTime = new Date(state.last_job_at).getTime();
  const now = Date.now();
  return now - lastJobTime;
}

/**
 * Check if GPU server should be shut down
 * Both conditions must be true:
 * - Runtime >= 50 minutes (prevent hourly billing rollover with buffer)
 * - Idle >= 10 minutes (no recent GPU jobs)
 *
 * @param state Current GPU state
 * @returns true if shutdown conditions are met
 */
export function shouldShutdown(state: GpuServerState): boolean {
  if (state.status !== 'running') {
    return false;
  }

  const runtime = getServerRuntime(state);
  const idle = getIdleTime(state);

  const RUNTIME_THRESHOLD = 50 * 60 * 1000; // 50 minutes
  const IDLE_THRESHOLD = 10 * 60 * 1000; // 10 minutes

  const runtimeExceeded = runtime >= RUNTIME_THRESHOLD;
  const isIdle = idle >= IDLE_THRESHOLD;

  return runtimeExceeded && isIdle;
}

/**
 * Update last job timestamp (called by GPU worker after processing job)
 * @param supabase Supabase client with service role
 */
export async function updateLastJobTimestamp(
  supabase: SupabaseClient<Database>
): Promise<void> {
  await updateGpuState(supabase, {
    last_job_at: new Date().toISOString(),
  });
}

/**
 * Signal that GPU is needed (called by CPU worker when routing to GPU)
 * @param supabase Supabase client with service role
 */
export async function signalGpuNeeded(
  supabase: SupabaseClient<Database>
): Promise<void> {
  const state = await loadGpuState(supabase);

  // Only set flag if GPU is currently stopped
  if (state.status === 'stopped') {
    await updateGpuState(supabase, {
      gpu_needed: true,
    });
  }
}

/**
 * Format runtime/idle time for logging
 * @param milliseconds Time in milliseconds
 * @returns Formatted string (e.g., "55m 30s")
 */
export function formatTime(milliseconds: number): string {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}
