-- Provenance for documents written through the API and the idempotency map of the
-- write route.
--
-- Schema change: NOT applied by this change set. The orchestrator runs the DDL after
-- approval. Every statement is guarded with IF NOT EXISTS, so a re-run is a no-op.

alter table public.documents add column if not exists origin text;
alter table public.documents add column if not exists via_api_key_id uuid references public.api_keys(id) on delete set null;

comment on column public.documents.origin is 'Write path that created the document: upload, zotero, zip, agent.';
comment on column public.documents.via_api_key_id is 'API key that delivered the document through POST /api/v1/documents; NULL for session uploads.';

-- No RLS policies on purpose: only the service role touches this table.
create table if not exists public.api_idempotency (
    api_key_id uuid not null references public.api_keys(id) on delete cascade,
    idempotency_key text not null,
    route text not null,
    document_id uuid references public.documents(id) on delete set null,
    created_at timestamptz not null default now(),
    primary key (api_key_id, idempotency_key, route)
);

comment on table public.api_idempotency is 'Idempotency-Key replay map for the write API (service role only).';

create index if not exists api_idempotency_created_at_idx on public.api_idempotency (created_at);
