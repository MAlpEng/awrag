-- Add document_summary_tsv generated tsvector column to documents table
-- Mirrors title_author_tsv pattern: 'simple' config, STORED, GIN index.
-- Used by hybrid_document_search keyword leg for recall on summary body text.

ALTER TABLE public.documents
ADD COLUMN IF NOT EXISTS document_summary_tsv tsvector
GENERATED ALWAYS AS (
  to_tsvector('simple', coalesce(document_summary, ''))
) STORED;

CREATE INDEX IF NOT EXISTS idx_documents_document_summary_tsv
ON public.documents USING GIN (document_summary_tsv);
