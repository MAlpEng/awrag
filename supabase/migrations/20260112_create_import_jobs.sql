-- Create import_jobs table for tracking ZIP import jobs
-- Step 1: Validation and counting only (no actual PDF ingestion)
-- Date: 2026-01-12

CREATE TABLE import_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,

  source TEXT NOT NULL CHECK (source IN ('generic_zip', 'zotero')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),

  storage_path TEXT NOT NULL,
  file_size BIGINT NOT NULL,

  total_files INTEGER DEFAULT 0,
  processed_files INTEGER DEFAULT 0,
  successful_files INTEGER DEFAULT 0,
  failed_files INTEGER DEFAULT 0,

  errors JSONB DEFAULT '[]'::jsonb,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,

  CONSTRAINT valid_file_counts CHECK (
    processed_files = successful_files + failed_files
    AND processed_files <= total_files
  )
);

-- Index for user queries (most common: list user's import jobs by date)
CREATE INDEX idx_import_jobs_user_id ON import_jobs(user_id, created_at DESC);

-- Index for status filtering (useful for background job processing)
CREATE INDEX idx_import_jobs_status ON import_jobs(status) WHERE status IN ('pending', 'processing');

-- Enable Row Level Security
ALTER TABLE import_jobs ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only view their own import jobs
CREATE POLICY "Users can view their own import jobs"
  ON import_jobs FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Users can only insert their own import jobs
CREATE POLICY "Users can insert their own import jobs"
  ON import_jobs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- RLS Policy: Users can only update their own import jobs
CREATE POLICY "Users can update their own import jobs"
  ON import_jobs FOR UPDATE
  USING (auth.uid() = user_id);

COMMENT ON TABLE import_jobs IS 'Tracks ZIP import jobs with validation and progress counters';
COMMENT ON COLUMN import_jobs.source IS 'Import source type: generic_zip for file uploads, zotero for Zotero API imports';
COMMENT ON COLUMN import_jobs.status IS 'Job status: pending → processing → completed/failed';
COMMENT ON COLUMN import_jobs.total_files IS 'Total number of PDF files found in ZIP';
COMMENT ON COLUMN import_jobs.processed_files IS 'Number of PDFs processed (Step 1: equals total_files after validation)';
COMMENT ON COLUMN import_jobs.successful_files IS 'Number of PDFs successfully ingested (Step 1: always 0, Step 2: actual count)';
COMMENT ON COLUMN import_jobs.failed_files IS 'Number of PDFs that failed ingestion (Step 1: always 0, Step 2: actual count)';
COMMENT ON COLUMN import_jobs.errors IS 'Array of error objects: [{file: string, error: string}]';
