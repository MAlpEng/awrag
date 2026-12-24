-- GPU Server State Tracking Table
-- Task #382 - 2026-01-19
--
-- Single-row table to track GPU server lifecycle state
-- Used by GPU controller for automated startup/shutdown

CREATE TABLE IF NOT EXISTS gpu_server_state (
  id SERIAL PRIMARY KEY,
  -- Server status: stopped, starting, running, stopping
  status TEXT NOT NULL CHECK (status IN ('stopped', 'starting', 'running', 'stopping')),
  -- Timestamp when server was started
  started_at TIMESTAMPTZ,
  -- Timestamp of last GPU job processed (heartbeat from GPU worker)
  last_job_at TIMESTAMPTZ,
  -- Flag set by CPU worker when GPU jobs are waiting
  gpu_needed BOOLEAN DEFAULT FALSE,
  -- Timestamp of last state update
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert initial state (stopped)
INSERT INTO gpu_server_state (status, gpu_needed)
VALUES ('stopped', FALSE);

-- Create index on status for quick lookups
CREATE INDEX IF NOT EXISTS idx_gpu_server_state_status
ON gpu_server_state(status);

-- Add comment for documentation
COMMENT ON TABLE gpu_server_state IS 'Tracks GPU server lifecycle state for automated startup/shutdown (Task #382)';
COMMENT ON COLUMN gpu_server_state.status IS 'Current server status: stopped, starting, running, stopping';
COMMENT ON COLUMN gpu_server_state.started_at IS 'Timestamp when server was started (for runtime calculation)';
COMMENT ON COLUMN gpu_server_state.last_job_at IS 'Timestamp of last GPU job processed (for idle detection)';
COMMENT ON COLUMN gpu_server_state.gpu_needed IS 'Flag indicating GPU jobs are waiting (set by CPU worker)';
