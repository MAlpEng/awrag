-- Migration: Add target column for CPU/GPU routing to embedding_jobs table
-- Task #368 - 2026-01-15
--
-- This migration enables hybrid CPU/GPU architecture for embedding generation:
-- - Adds 'target' column to specify job destination ('cpu', 'gpu', or 'auto')
-- - Adds index for efficient worker polling by target
-- - Updates get_next_embedding_job() RPC to support target filtering
--
-- Design:
-- - Default 'auto' allows dynamic routing based on queue backlog
-- - 'cpu' for always-on CPU worker (low load, <10 jobs, <1000 chunks)
-- - 'gpu' for on-demand GPU worker (high load, ≥10 jobs OR ≥1000 chunks)
-- - Backwards compatible: existing jobs default to 'auto'

-- ============================================================================
-- Step 1: Add target column with CHECK constraint
-- ============================================================================

ALTER TABLE embedding_jobs
  ADD COLUMN target TEXT NOT NULL DEFAULT 'auto'
  CHECK (target IN ('cpu', 'gpu', 'auto'));

COMMENT ON COLUMN embedding_jobs.target IS
  'Embedding service target: cpu (always-on), gpu (on-demand), auto (routing decision at poll time)';

-- ============================================================================
-- Step 2: Add index for worker polling (target + status + created_at)
-- ============================================================================

-- This index optimizes worker queries that filter by target and status
-- Worker query pattern: WHERE target = 'cpu' AND status IN ('pending', 'processing')
CREATE INDEX idx_embedding_jobs_target_status
  ON embedding_jobs(target, status, created_at)
  WHERE status IN ('pending', 'processing', 'failed');

COMMENT ON INDEX idx_embedding_jobs_target_status IS
  'Optimizes worker polling queries filtering by target and status';

-- ============================================================================
-- Step 3: Update get_next_embedding_job() RPC function
-- ============================================================================

-- Drop existing function
DROP FUNCTION IF EXISTS get_next_embedding_job();

-- Recreate with optional target_filter parameter
CREATE OR REPLACE FUNCTION get_next_embedding_job(target_filter TEXT DEFAULT NULL)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  status TEXT,
  target TEXT,
  payload JSONB,
  attempts INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ej.id,
    ej.user_id,
    ej.status,
    ej.target,
    ej.payload,
    ej.attempts
  FROM embedding_jobs ej
  WHERE
    -- Select pending jobs OR failed jobs ready for retry
    (ej.status = 'pending' OR (ej.status = 'failed' AND ej.attempts < 3 AND ej.next_retry_at <= NOW()))
    -- Optional target filtering (NULL = all jobs, backwards compatible)
    AND (target_filter IS NULL OR ej.target = target_filter)
  ORDER BY ej.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_next_embedding_job IS
  'Worker polling with optional target filter for CPU/GPU worker separation.
   NULL target_filter returns any job (backwards compatible).
   Specific target (cpu/gpu) filters jobs for that worker.
   Uses FOR UPDATE SKIP LOCKED for exactly-once processing.';

-- ============================================================================
-- Verification queries (commented out, for manual testing)
-- ============================================================================

-- Verify target column added:
-- SELECT column_name, data_type, column_default, is_nullable
-- FROM information_schema.columns
-- WHERE table_name = 'embedding_jobs' AND column_name = 'target';

-- Verify index created:
-- SELECT indexname, indexdef
-- FROM pg_indexes
-- WHERE tablename = 'embedding_jobs' AND indexname = 'idx_embedding_jobs_target_status';

-- Test RPC function without filter (all jobs):
-- SELECT * FROM get_next_embedding_job(NULL);

-- Test RPC function with 'cpu' filter:
-- SELECT * FROM get_next_embedding_job('cpu');

-- Test RPC function with 'gpu' filter:
-- SELECT * FROM get_next_embedding_job('gpu');

-- Check existing jobs have default 'auto' target:
-- SELECT target, COUNT(*) FROM embedding_jobs GROUP BY target;
