-- Add title_author_tsv generated tsvector column to documents table
-- Combines original_name, metadata title, and metadata authors into a single
-- searchable tsvector so that hybrid_search keyword leg can match document-level
-- signals (e.g. "Belmrabet paper", "Lagrangian Monte Carlo").
-- Uses 'simple' config to match the existing content_tsv on document_chunks.
--
-- Authors flattening: translate(jsonb_array::text, '[]"', '  ') strips JSON
-- brackets and quotes from the array's text representation, yielding a
-- space-separated string of author names. This avoids ARRAY(SELECT ...) which
-- is not allowed in STORED generated column expressions.

ALTER TABLE public.documents
ADD COLUMN title_author_tsv tsvector
GENERATED ALWAYS AS (
  to_tsvector('simple',
    coalesce(original_name, '') ||
    ' ' ||
    coalesce(metadata->'normalized'->>'title', metadata->'raw'->>'title', '') ||
    ' ' ||
    translate(
      coalesce(
        metadata->'normalized'->'authors',
        metadata->'raw'->'authors',
        '[]'::jsonb
      )::text,
      '[]"', '  '
    )
  )
) STORED;

CREATE INDEX idx_documents_title_author_tsv
ON public.documents USING GIN (title_author_tsv);
