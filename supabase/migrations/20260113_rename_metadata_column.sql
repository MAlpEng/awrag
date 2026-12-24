-- Migration: Rename zotero_metadata to metadata and add import tracking fields
-- Date: 2026-01-13
-- Purpose: Unify metadata storage for all sources (Zotero, RIS, BibTeX) with envelope structure

BEGIN;

-- ===================================================================
-- PART 1: Rename and Transform documents.zotero_metadata → metadata
-- ===================================================================

-- Step 1: Add new metadata column
ALTER TABLE public.documents
ADD COLUMN IF NOT EXISTS metadata jsonb;

-- Step 2: Transform existing zotero_metadata to envelope format
-- Only transform non-null values, preserve NULL for bulk uploads
UPDATE public.documents
SET metadata = jsonb_build_object(
  'source', 'zotero',
  'raw', zotero_metadata,
  'normalized', jsonb_build_object(
    'title', COALESCE(zotero_metadata->>'title', ''),
    'authors', COALESCE(zotero_metadata->'authors', '[]'::jsonb),
    'year', COALESCE((zotero_metadata->>'year')::integer, null),
    'doi', zotero_metadata->>'doi',
    'journal', zotero_metadata->>'journal',
    'tags', COALESCE(zotero_metadata->'tags', '[]'::jsonb)
  )
)
WHERE zotero_metadata IS NOT NULL;

-- Step 3: Verify transformation
DO $$
DECLARE
  transformed_count INTEGER;
  null_count INTEGER;
BEGIN
  -- Count transformed records
  SELECT COUNT(*) INTO transformed_count
  FROM public.documents
  WHERE metadata IS NOT NULL;

  -- Count preserved nulls
  SELECT COUNT(*) INTO null_count
  FROM public.documents
  WHERE metadata IS NULL AND zotero_metadata IS NULL;

  -- Log results
  RAISE NOTICE 'Transformed % records to envelope format', transformed_count;
  RAISE NOTICE 'Preserved % NULL metadata records', null_count;
END $$;

-- Step 4: Drop old column (after verification)
ALTER TABLE public.documents
DROP COLUMN IF EXISTS zotero_metadata;

-- Step 5: Add comment to new column
COMMENT ON COLUMN public.documents.metadata IS 'Unified metadata envelope with source, raw, and normalized fields. Supports Zotero, RIS, BibTeX sources.';

-- ===================================================================
-- PART 2: Add tracking fields to import_jobs table
-- ===================================================================

-- Add matched_count field (number of successfully matched PDF+metadata pairs)
ALTER TABLE public.import_jobs
ADD COLUMN IF NOT EXISTS matched_count integer DEFAULT 0;

-- Add unmatched_pdfs field (PDFs without metadata)
ALTER TABLE public.import_jobs
ADD COLUMN IF NOT EXISTS unmatched_pdfs integer DEFAULT 0;

-- Add unmatched_metadata field (metadata entries without matching PDFs)
ALTER TABLE public.import_jobs
ADD COLUMN IF NOT EXISTS unmatched_metadata integer DEFAULT 0;

-- Add comments
COMMENT ON COLUMN public.import_jobs.matched_count IS 'Number of PDFs successfully matched with metadata entries';
COMMENT ON COLUMN public.import_jobs.unmatched_pdfs IS 'Number of PDFs without matching metadata entries';
COMMENT ON COLUMN public.import_jobs.unmatched_metadata IS 'Number of metadata entries without matching PDFs';

-- ===================================================================
-- PART 3: Create index on metadata for performance
-- ===================================================================

-- GIN index for JSONB queries on metadata
CREATE INDEX IF NOT EXISTS idx_documents_metadata_gin
ON public.documents USING GIN (metadata);

-- Index on metadata source for filtering
CREATE INDEX IF NOT EXISTS idx_documents_metadata_source
ON public.documents ((metadata->>'source'));

-- ===================================================================
-- PART 4: Validation and verification
-- ===================================================================

DO $$
DECLARE
  total_docs INTEGER;
  docs_with_metadata INTEGER;
  docs_without_metadata INTEGER;
  zotero_docs INTEGER;
BEGIN
  -- Count total documents
  SELECT COUNT(*) INTO total_docs FROM public.documents;

  -- Count documents with metadata
  SELECT COUNT(*) INTO docs_with_metadata
  FROM public.documents
  WHERE metadata IS NOT NULL;

  -- Count documents without metadata
  SELECT COUNT(*) INTO docs_without_metadata
  FROM public.documents
  WHERE metadata IS NULL;

  -- Count Zotero-sourced documents
  SELECT COUNT(*) INTO zotero_docs
  FROM public.documents
  WHERE metadata->>'source' = 'zotero';

  -- Verification report
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Migration Verification Report';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Total documents: %', total_docs;
  RAISE NOTICE 'Documents with metadata: %', docs_with_metadata;
  RAISE NOTICE 'Documents without metadata: %', docs_without_metadata;
  RAISE NOTICE 'Zotero-sourced documents: %', zotero_docs;
  RAISE NOTICE '========================================';

  -- Sanity check: All metadata entries should have 'source' field
  IF EXISTS (
    SELECT 1 FROM public.documents
    WHERE metadata IS NOT NULL AND metadata->>'source' IS NULL
  ) THEN
    RAISE EXCEPTION 'Migration failed: Found metadata entries without source field';
  END IF;

  RAISE NOTICE 'Migration completed successfully!';
END $$;

COMMIT;

-- ===================================================================
-- ROLLBACK INSTRUCTIONS (if needed)
-- ===================================================================
-- To rollback this migration:
--
-- BEGIN;
--
-- -- Restore zotero_metadata column
-- ALTER TABLE public.documents ADD COLUMN zotero_metadata jsonb;
--
-- -- Extract raw Zotero data back from envelope
-- UPDATE public.documents
-- SET zotero_metadata = metadata->'raw'
-- WHERE metadata->>'source' = 'zotero';
--
-- -- Drop metadata column
-- ALTER TABLE public.documents DROP COLUMN metadata;
--
-- -- Remove tracking fields
-- ALTER TABLE public.import_jobs DROP COLUMN matched_count;
-- ALTER TABLE public.import_jobs DROP COLUMN unmatched_pdfs;
-- ALTER TABLE public.import_jobs DROP COLUMN unmatched_metadata;
--
-- -- Drop indexes
-- DROP INDEX IF EXISTS idx_documents_metadata_gin;
-- DROP INDEX IF EXISTS idx_documents_metadata_source;
--
-- COMMIT;
