-- API key scopes, project allowlist and expiry.
--
-- This is a schema change and is NOT applied by this change set: the
-- orchestrator runs the DDL manually after approval. It is idempotent because
-- every statement uses `add column if not exists`.

alter table public.api_keys add column if not exists scopes text[] not null default '{}';
alter table public.api_keys add column if not exists project_ids uuid[];
alter table public.api_keys add column if not exists expires_at timestamptz;

comment on column public.api_keys.scopes is 'Allowed actions for this key; empty array means full access.';
comment on column public.api_keys.project_ids is 'Allowlist of project ids; NULL means all projects.';
comment on column public.api_keys.expires_at is 'Expiry timestamp; NULL means no expiry.';
