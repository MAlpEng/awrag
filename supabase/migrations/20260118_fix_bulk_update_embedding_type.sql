-- Fix bulk_update_chunk_embeddings RPC function
-- Root cause: embedding parameter was TEXT instead of JSONB
-- This caused PostgreSQL to fail parsing vector values

CREATE OR REPLACE FUNCTION bulk_update_chunk_embeddings(
  chunk_updates JSONB
)
RETURNS INTEGER AS $$
DECLARE
  affected_rows INTEGER;
BEGIN
  UPDATE document_chunks AS dc
  SET embedding = (cu.embedding::text)::vector(768)
  FROM jsonb_to_recordset(chunk_updates) AS cu(
    chunk_id UUID,
    embedding JSONB  -- FIXED: Changed from TEXT to JSONB
  )
  WHERE dc.id = cu.chunk_id;

  GET DIAGNOSTICS affected_rows = ROW_COUNT;
  RETURN affected_rows;
END;
$$ LANGUAGE plpgsql;
