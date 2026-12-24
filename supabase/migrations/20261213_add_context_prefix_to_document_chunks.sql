-- ============================================================================
-- Add context_prefix column to document_chunks
-- ============================================================================
-- Contextual Retrieval: jedem neu erzeugten Chunk wird vor dem Embedding ein
-- kurzer, deterministischer Dokumentkontext vorangestellt.
--
-- Bewusst KEIN Backfill (Anthropic-Kontext-Verfahren): bestehende Zeilen bleiben
-- unangetastet (context_prefix IS NULL -> Pfad laeuft exakt wie heute).
-- Kein Index, kein UPDATE, keine Aenderung bestehender Zeilen.
-- ============================================================================

alter table public.document_chunks
  add column if not exists context_prefix text;
