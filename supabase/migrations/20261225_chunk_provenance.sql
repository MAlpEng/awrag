-- Chunk provenance: which page and which section a chunk came from.
-- Additive and idempotent. Not applied to the database by the worker that wrote
-- this file (see task t_369248d8); the orchestrator applies it with
-- scripts/supabase-sql.sh -f before deploying.
--
-- page:    1-based page number of the source PDF (NULL for DOCX/XLSX/MD/TXT,
--          which carry no pages, and for every chunk uploaded before this change).
-- section: last markdown heading path seen above the chunk (NULL when the source
--          had no headings).

alter table public.document_chunks add column if not exists page integer;
alter table public.document_chunks add column if not exists section text;

comment on column public.document_chunks.page is
  'Source page number (1-based), written by the PDF converter page markers and the markdown chunker. NULL for formats without pages or chunks ingested before 2026-12-23.';

comment on column public.document_chunks.section is
  'Markdown heading path the chunk sits under (last seen heading), written by chunkMarkdownByHeaders. NULL when the source had no headings.';
