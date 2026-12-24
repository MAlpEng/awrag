-- Chunk kind: one coarse type per chunk (text, table, code, heading, list, image).
-- Additive and idempotent. Not applied to the database by the worker that wrote
-- this file; the orchestrator applies it with scripts/supabase-sql.sh -f before
-- deploying.
--
-- NULL for every chunk ingested before this change: there is no backfill.
-- Search and MCP treat NULL as "no kind" and do not weight by it.

alter table public.document_chunks add column if not exists kind text;

comment on column public.document_chunks.kind is
  'Coarse chunk kind derived by the markdown chunker: text, table, code, heading, list or image. NULL for chunks ingested before 2026-12-27 (no backfill) and for rows whose kind could not be derived.';
