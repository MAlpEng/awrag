-- Fix bulk_update_chunk_embeddings RPC function
-- Root cause: Migration 1 used vector[] (can't parse JSON), Migration 2 changed signature entirely
-- Solution: Keep 3-parameter signature, use JSONB for embeddings, proper casting inside function

-- Drop old function versions (multiple signatures exist from previous migrations)
DROP FUNCTION IF EXISTS bulk_update_chunk_embeddings(uuid[], vector[], uuid);
DROP FUNCTION IF EXISTS bulk_update_chunk_embeddings(JSONB);

CREATE OR REPLACE FUNCTION bulk_update_chunk_embeddings(
  p_chunk_ids uuid[],
  p_embeddings JSONB,  -- ✅ Accept as JSONB (JSON-serialized number[][])
  p_user_id uuid
)
RETURNS INTEGER AS $$
DECLARE
  affected_rows INTEGER;
BEGIN
  UPDATE document_chunks AS dc
  SET embedding = ((p_embeddings -> (idx - 1)::int)::text)::vector(768)
  FROM UNNEST(p_chunk_ids) WITH ORDINALITY AS data(chunk_id, idx)
  WHERE dc.id = data.chunk_id
    AND dc.user_id = p_user_id;

  GET DIAGNOSTICS affected_rows = ROW_COUNT;

  IF affected_rows != array_length(p_chunk_ids, 1) THEN
    RAISE EXCEPTION 'Chunk count mismatch: expected %, got %',
      array_length(p_chunk_ids, 1), affected_rows;
  END IF;

  RETURN affected_rows;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION bulk_update_chunk_embeddings(uuid[], JSONB, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION bulk_update_chunk_embeddings(uuid[], JSONB, uuid) TO service_role;

COMMENT ON FUNCTION bulk_update_chunk_embeddings IS 'Batch update chunk embeddings in single query (Task #378 fix: 333x-660x faster than sequential loop)';
