-- Create embedding_jobs table for CPU-only embedding job queue
-- Step 1: Minimal, robust Postgres-backed queue with FOR UPDATE SKIP LOCKED
-- Date: 2026-01-14

CREATE TABLE embedding_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),

  payload JSONB NOT NULL,
  -- Structure: {
  --   type: 'summary' | 'chunks' | 'query',
  --   texts: string[],  -- Array of text strings to embed
  --   document_id: UUID (optional),  -- For linking results
  --   chunk_ids: UUID[] (optional),  -- For batch chunk updates
  --   metadata: {...}  -- source, filename, etc.
  -- }

  result JSONB,
  -- Structure: {
  --   embeddings: number[][],  -- Array of 768-dim vectors
  --   processing_time_ms: number,
  --   error_details: {...}
  -- }

  attempts INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  next_retry_at TIMESTAMPTZ,

  CONSTRAINT max_attempts CHECK (attempts <= 3)
);

-- Index for worker polling (most critical query)
CREATE INDEX idx_embedding_jobs_status_created
  ON embedding_jobs(status, created_at)
  WHERE status IN ('pending', 'processing');

-- Index for user queries (list my jobs)
CREATE INDEX idx_embedding_jobs_user_id
  ON embedding_jobs(user_id, created_at DESC);

-- Index for retry queue (find jobs ready for retry)
CREATE INDEX idx_embedding_jobs_retry
  ON embedding_jobs(next_retry_at)
  WHERE status = 'failed' AND attempts < 3;

-- Enable Row Level Security
ALTER TABLE embedding_jobs ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only view their own embedding jobs
CREATE POLICY "Users can view their own embedding jobs"
  ON embedding_jobs FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Service role (worker) can do anything
-- Users cannot directly insert/update (server-side only via service role)

-- Comments for documentation
COMMENT ON TABLE embedding_jobs IS 'CPU-only embedding job queue using Postgres with FOR UPDATE SKIP LOCKED for exactly-once processing';
COMMENT ON COLUMN embedding_jobs.status IS 'Job status: pending → processing → completed/failed';
COMMENT ON COLUMN embedding_jobs.payload IS 'Job data: type, texts array, optional document_id/chunk_ids for result linking';
COMMENT ON COLUMN embedding_jobs.result IS 'Embedding vectors (768-dim) and processing metadata';
COMMENT ON COLUMN embedding_jobs.attempts IS 'Retry counter (max 3 attempts)';
COMMENT ON COLUMN embedding_jobs.next_retry_at IS 'Exponential backoff: 5s, 25s, 125s delays';

---

-- SQL function for worker polling with FOR UPDATE SKIP LOCKED
CREATE OR REPLACE FUNCTION get_next_embedding_job()
RETURNS TABLE (
  id UUID,
  user_id UUID,
  status TEXT,
  payload JSONB,
  attempts INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    ej.id,
    ej.user_id,
    ej.status,
    ej.payload,
    ej.attempts
  FROM embedding_jobs ej
  WHERE
    ej.status = 'pending'
    OR (ej.status = 'failed' AND ej.attempts < 3 AND ej.next_retry_at <= NOW())
  ORDER BY ej.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_next_embedding_job() IS 'Worker polling function using FOR UPDATE SKIP LOCKED for exactly-once job processing';
