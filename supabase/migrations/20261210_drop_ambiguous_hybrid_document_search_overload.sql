-- ============================================================================
-- Drop the ambiguous 8-argument overload of hybrid_document_search
-- ============================================================================
-- Date: 2026-12-10
-- Task: Remove the second overload so PostgREST/RPC calls are unambiguous.
--
-- Problem (verified in production):
--   Two overloads existed in public:
--     A) (vector, uuid, double precision, integer, uuid[], jsonb, text)
--        -> 7 args, similarity_threshold DEFAULT 0.3
--     B) (vector, uuid, double precision, integer, uuid[], jsonb, text, text[])
--        -> 8 args, similarity_threshold DEFAULT 0.5, additionally filters
--           doc_category via include_doc_categories
--   The app call (src/app/api/v1/search/route.ts) sends 7 named arguments.
--   Since the 8th argument stopped being sent, Postgres could not choose
--   between the candidates and PostgREST returned:
--     'Could not choose the best candidate function between: ...(7 args), ...(8 args)'
--   Consequence: Stage 1 (basket retrieval) failed on every search, the search
--   ran in fallback mode, and document summaries were missing from the API
--   response (empty summary in the extension).
--
--   The LLM-guessed hard category filter (include_doc_categories) was
--   deliberately removed from the query pipeline, so overload B is unwanted.
--
-- What this migration does:
--   Exactly one statement: drop overload B by its explicit argument-type list.
--   The remaining overload (A) keeps similarity_threshold DEFAULT 0.3, and the
--   application passes 0.3 explicitly, so the default is irrelevant in practice.
--   No CREATE OR REPLACE, no other DDL.
--
-- Rollback: 20261210_backup_hybrid_document_search_with_categories.sql holds the
--   verbatim original definition of overload B (documentation only — do NOT
--   apply it in a normal migration run; it would reintroduce the ambiguity).
-- ============================================================================

drop function if exists public.hybrid_document_search(vector, uuid, double precision, integer, uuid[], jsonb, text, text[]);

-- Guard: exactly one overload must remain, otherwise fail this migration loudly.
do $$
declare n int;
begin
  select count(*) into n from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
   where ns.nspname = 'public' and p.proname = 'hybrid_document_search';
  if n <> 1 then
    raise exception 'Erwartet genau eine Ueberladung von hybrid_document_search, gefunden %', n;
  end if;
end $$;
