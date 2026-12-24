-- pgvector fuer awRAG (document_chunks.embedding, documents.summary_embedding).
--
-- Schema public, nicht extensions: die Produktionsdatenbank hat die Extension
-- dort liegen, und die Migrationen schreiben den Typ als public.vector(768).
-- pgcrypto liegt dagegen in extensions (deshalb PGRST_DB_EXTRA_SEARCH_PATH=
-- public,extensions in compose.selfhost.yaml).
--
-- Laeuft nur bei leerem PGDATA; der Migrations-Runner setzt dieselbe Anweisung
-- zusaetzlich idempotent ab, damit auch ein bestehendes Volume sie bekommt.
create extension if not exists vector;
