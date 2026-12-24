# Self-hosting awRAG

awRAG is a document search and retrieval platform: you upload documents, and every
client you connect gets cited retrieval over that corpus. This repository contains
everything needed to run it on your own machine — web app, database schema, auth,
REST, file storage, PDF conversion and a local embedding service.

**Source code offer (AGPL section 13).** awRAG is licensed under AGPL-3.0-only. If you
run this stack — modified or not — users interacting with it over a network must be
able to get the Corresponding Source. For the unmodified program that is this
repository:

- Repository: `https://github.com/MAlpEng/awrag`
- License text: [`LICENSE`](../../LICENSE) · third-party notices: [`NOTICE`](../../NOTICE)
- If someone else operates an instance for you, ask that operator for the source of
  *their* version; the obligation is theirs, not a support promise.

## What you get, what you do not get

| Included | Not included |
|---|---|
| Web app (Next.js), browser extension source (`chrome-extension/`) | A hosted account, billing, plans, checkout |
| Postgres + pgvector schema, search functions, RLS | Teams / shared workspaces |
| Auth (GoTrue), REST (PostgREST), Storage, nginx gateway | Image transformation (`imgproxy`), Realtime |
| PDF/DOCX/PPTX/RIS/BibTeX/ZIP ingestion | Any language model or API key — you bring your own |
| Local CPU embedding service (768 dims, multilingual) | A GPU embedding worker in the compose file |
| One-shot migration runner, `.env.example` with every variable | SLA, support contract, high availability |

The stack is a single-host setup. It is not hardened for the open internet: every
published port binds `127.0.0.1`. Put a reverse proxy with TLS in front of it if other
people are supposed to reach it.

What works end to end in this stack:

- Upload of PDF, DOCX, PPTX, TXT/MD, Zotero/Mendeley RIS/BibTeX and ZIP bundles
- Chunking, a summary per document, local embeddings (768 dimensions, multilingual)
- Hybrid search (pgvector + German/English lexical index), optional listwise re-ranking
- Generated answers with passage citations via `POST /api/v1/answer`
- API keys, OAuth, the MCP endpoint (`/api/v1/mcp`) and the browser extension (point its
  Supabase URL and API base at your host)

## Requirements

| Item | Minimum | Notes |
|---|---|---|
| OS | Linux x86_64 | `app` and `worker` use `network_mode: host`, so Docker Desktop on macOS/Windows will not work as written (see below) |
| Docker | Engine 24+ with Compose v2 | `docker compose version` must work |
| RAM | 8 GB | Postgres, app, gateway and the local embedding model together |
| Disk | 25 GB | Images are a few GB, the embedding model ~1 GB, plus your documents |
| CPU | 2 cores | Local embedding runs on CPU |
| Network | outbound HTTPS during the build | base images, npm registry, PyPI, model weights |

Ports used, all bound to `127.0.0.1` only — change them in `.env` if they collide:
3000 (app), 8000 (Supabase API gateway), 8011 (embedding), 8001 (PDF converter),
5432 (Postgres).

Why host networking for `app` and `worker`: `NEXT_PUBLIC_SUPABASE_URL` is compiled into
the browser bundle, so browser and server must use the same URL. In a bridge network
`localhost:8000` would be the app container itself. With host networking both point at
the published loopback port of the gateway, and the process still binds `127.0.0.1`
only (`HOSTNAME=127.0.0.1`).

## Step by step

### 1. Get the code and generate the secrets

```bash
git clone https://github.com/MAlpEng/awrag.git awrag
cd awrag

./scripts/selfhost-init-env.sh      # writes .env (mode 600), generates all secrets
```

The script generates `POSTGRES_PASSWORD`, `JWT_SECRET` and `EMBEDDING_API_KEY`, and
derives `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` as HS256 JWTs signed with
`JWT_SECRET`. It never overwrites an existing `.env` (use `--force`). Deriving those
two keys by hand is possible but pointless — a mismatch with `JWT_SECRET` makes every
login fail with 401.

### 2. Add your own model key (BYO)

Three values are yours to set:

```ini
AI_SERVICE_URL=https://api.openai.com/v1     # any OpenAI-compatible endpoint
AI_SERVICE_KEY=sk-...                        # your key, stays on your machine
AI_MODEL_ID=gpt-4o-mini                      # any chat model that follows instructions
```

`OPENAI_BASE_URL` / `OPENAI_API_KEY` are accepted as aliases; `AI_*` wins if both are
set. Working endpoints are anything that speaks OpenAI-compatible
`/chat/completions`: a hosted provider, vLLM, Ollama, OpenRouter, a gateway in your own
network.

Without these values search still works (database + embeddings), but query
understanding, optional re-ranking and generated answers fall back to the plain
retrieval path. Nothing leaves your machine except those model calls and — only if you
switch `EMBEDDING_PROVIDER` — the embedding requests.

Every other variable already has a working default. The complete list, one comment per
variable, is in [`.env.example`](../../.env.example).

### 3. Start the stack

```bash
docker compose -f compose.selfhost.yaml up -d --build
```

The first build takes roughly 5 to 10 minutes (npm install, Next.js build, Python
wheels). Migrations run as a one-shot container before the app starts
(`depends_on: service_completed_successfully`), so there is no manual schema step.

### 4. Check that it is actually up

```bash
docker compose -f compose.selfhost.yaml ps          # all healthy / running, migrate exited 0
curl -s localhost:3000/api/health                   # {"status":"ok","service":"awrag-app"}
curl -s localhost:8000/auth/v1/health               # GoTrue
curl -s localhost:8011/health                       # embedding model loaded
curl -s localhost:8001/health                       # PDF converter
docker compose -f compose.selfhost.yaml logs --tail 50 migrate
docker compose -f compose.selfhost.yaml logs -f worker   # must not loop on errors
```

`/api/health` is deliberately a liveness ping: it answers 200 even when the database or
the embedding service is down, so use the other checks (and `ps`) to know the stack
works. The `worker` is what turns an upload into searchable chunks — the app only
writes rows into `embedding_jobs`, the worker fetches them and asks the embedding
service for vectors. Without it every document stays at `processing`.

### 5. First upload

1. Open <http://localhost:3000> and sign up. E-mail confirmation is off by default
   (`MAILER_AUTOCONFIRM=true`), so no SMTP is needed.
2. Create a project.
3. Upload a PDF. Watch `docker compose -f compose.selfhost.yaml logs -f worker`: the
   document goes `processing` → `ready` once the vectors are written.
4. Search it in the app, then create an API key under Settings → API keys and use it
   against `/api/v1/search`, `/api/v1/generate`, `/api/v1/answer` or `/api/v1/mcp`.

## Embeddings: local by default, cloud as the optional heavy path

`EMBEDDING_PROVIDER=local` (the default) uses `services/embedding-service`:
`paraphrase-multilingual-mpnet-base-v2`, 768 dimensions, CPU only, no external calls.
The model weights are baked into the image at build time; `EMBEDDING_PREFETCH_MODEL=0`
skips that and loads them on first start instead (the `embedding-models` volume keeps
them). This path costs nothing per call and is the reason the stack runs on one box.

`EMBEDDING_PROVIDER=openai` (alias `nebius`) sends the same texts to an
OpenAI-compatible `/embeddings` endpoint, configured through `OPENAI_BASE_URL` /
`OPENAI_API_KEY`. What that costs and when it is worth it:

| | `local` (default) | `openai` / `nebius` (heavy path) |
|---|---|---|
| Money | none beyond the machine | you pay your provider's embedding price for every chunk ingested, every summary, and every query — the price list is your provider's; this repository states no numbers |
| Speed | CPU-bound, one to a few dozen ms per chunk | network round trip per batch, usually faster in wall-clock |
| Data | text never leaves the host | document text leaves the host to that provider |
| When to use | default; small to medium corpora, privacy first | very large initial imports, or a corpus you re-embed often |

Both paths must return 768 dimensions, because `document_chunks.embedding` is
`vector(768)`; the client refuses anything else. Switching providers later invalidates
existing vectors: set `embedding = null` for the affected chunks and re-run the worker,
otherwise queries compare vectors from two different models.

A GPU embedding path exists in the code (`npm run worker:embedding:gpu`,
`scripts/gpu-controller.ts`) but is not part of `compose.selfhost.yaml` — it needs a GPU
host and its own orchestration.

## Updating

```bash
git pull
docker compose -f compose.selfhost.yaml build app worker
docker compose -f compose.selfhost.yaml up -d    # runs the migrate service again
```

The migration runner is idempotent and records every applied file in
`public.schema_migrations`, so re-running it applies only new files. Two things to know:

- `NEXT_PUBLIC_*` values are compiled into the browser bundle: changing one requires
  `build app` (and then `up -d`), not just a restart.
- The runner stops at the first error and applies one file per transaction, so a broken
  migration leaves the database at the previous file, not half-way through one. Read
  `logs migrate` in that case.

## Backup and restore

Two things must be saved together: the database and the uploaded files. A database dump
alone restores rows whose documents are gone.

```bash
# database (logical dump, custom format)
docker compose -f compose.selfhost.yaml exec -T db \
  pg_dump -U postgres -d postgres -Fc > awrag-db-$(date +%F).dump

# uploaded files (named volume)
docker run --rm -v awrag_storage-data:/from -v "$PWD":/to alpine \
  tar czf /to/awrag-storage-$(date +%F).tar.gz -C /from .
```

Restore into a fresh instance:

```bash
docker compose -f compose.selfhost.yaml down
docker volume rm awrag_db-data awrag_storage-data
docker compose -f compose.selfhost.yaml up -d db auth rest storage gateway
docker compose -f compose.selfhost.yaml exec -T db \
  pg_restore -U postgres -d postgres --clean --if-exists --no-owner < awrag-db-YYYY-MM-DD.dump
docker run --rm -v awrag_storage-data:/to -v "$PWD":/from alpine \
  tar xzf /from/awrag-storage-YYYY-MM-DD.tar.gz -C /to
docker compose -f compose.selfhost.yaml up -d
```

The dump already contains `public.schema_migrations`, so the migrate service on the
final `up -d` sees everything as applied instead of replaying it. Restore the storage
archive with the stack stopped, otherwise the running storage service may keep stale
handles on replaced files.

## Migrations

Applied automatically on `up`. To run them again explicitly (idempotent):

```bash
docker compose -f compose.selfhost.yaml run --rm migrate
```

The runner applies `supabase/migrations/*.sql` in filename order, one transaction per
file, skips `*_backup_*` files (rollback snapshots, not schema changes), and refuses a
database that already has `public.documents` but no `public.schema_migrations` — that
looks like a pre-runner database and is not replayed blindly.

`20260101_base_schema.sql` is the baseline: a schema-only dump of the database the
project runs in production. `supabase/selfhost/baseline-manifest.txt` lists the
migration files already contained in that dump; the runner records them as applied
instead of replaying them. Replaying the whole history would create several overloads of
`hybrid_search` (8, 9 and 10 arguments), and PostgREST cannot choose between them, which
silently kills the first retrieval stage. The runner fails loudly if it finds more than
one signature per application RPC.

Measured on an empty data directory: 3 files applied, 36 booked as baseline, 6 skipped
(backup snapshots); second run 0 applied / 45 skipped.

## Known limits

- **No billing, no plans, no checkout.** The Stripe/Fastspring endpoints are stubs here;
  `NEXT_PUBLIC_USE_STRIPE=false`. There are no usage limits and no quota enforcement.
- **No teams.** Accounts are single-user; there is no shared-workspace provisioning.
- **No SLA and no support contract.** Issues are handled in the public repository's issue
  tracker, best effort, without a response time.
- **No high availability.** One host, one Postgres, named volumes. Backups are your job
  (see above).
- **No TLS, no proxy.** Everything binds `127.0.0.1`. Exposure to a network is your
  reverse proxy's and your certificate's business.
- **No image transformation, no Realtime, no Storage UI.** Those services are not part of
  the stack.
- **No e-mail by default.** With `MAILER_AUTOCONFIRM=true` no SMTP is needed; password
  reset mails require setting `SMTP_*`.
- **Linux x86_64 only as written**, because of `network_mode: host` for app and worker.
- **`LAYOUT_VLM_ENABLED` is a reserved switch.** This version contains no VLM code path;
  PDFs are parsed by the PDF converter with a local text-extraction fallback.
- **Not every hosted feature.** Anything that depends on the hosted infrastructure (e.g.
  the download page for the packaged extension) is absent; the extension is source code
  you build yourself (`chrome-extension/`).

## Where to read next

| File | Content |
|---|---|
| [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) | the five failures that actually happen on a first start |
| [`../document_upload_pipeline.md`](../document_upload_pipeline.md) | what happens between upload and searchable chunk |
| [`../basket-retrieval.md`](../basket-retrieval.md) | the two retrieval stages, thresholds, rerank |
| [`../../evals/README.md`](../../evals/README.md) | how retrieval quality is measured here, and what was measured |
| [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md) | DCO sign-off, no CLA |
| [`../../SECURITY.md`](../../SECURITY.md) | how to report a vulnerability privately |

## Switches that change behaviour

Runtime switches live in `.env`, not in code:

| Variable | Default | Effect |
|---|---|---|
| `EMBEDDING_PROVIDER` | `local` | `local` = CPU service in this stack; `openai`/`nebius` = external `/embeddings` |
| `RERANK_ENABLED` | `false` | listwise re-rank via the chat model, one extra model call per search; measured in this repository as no proven quality gain |
| `RERANK_MIN_SCORE`, `RERANK_RELATIVE_MIN_RATIO` | `0.05`, `0.25` | absolute floor and fraction of the top score for the reranked result set |
| `CONTEXTUAL_CHUNKS` | `false` | chunk prefix (file name + summary head); measured −13.6 pp recall in this design |
| `DOC_SCOPE_NARROWING` | `0` | `0` = an empty project selection searches all folders (product decision) |
| `DISABLE_SIGNUP` | `false` | `false` = anyone with an e-mail address can create an account on your instance |
| `MAILER_AUTOCONFIRM` | `true` | no SMTP needed; set `SMTP_*` if you need password reset mails |

## Appendix: run the app against a Supabase stack you already have

If you already operate Postgres + Auth + REST + Storage (for example the official
[`supabase/docker`](https://github.com/supabase/supabase/tree/master/docker) checkout),
skip the compose file and use only the migration runner and the app:

```bash
PGHOST=127.0.0.1 PGUSER=postgres PGPASSWORD=… \
MIGRATIONS_DIR=supabase/migrations \
BASELINE_MANIFEST=supabase/selfhost/baseline-manifest.txt \
sh scripts/selfhost-migrate.sh
```

Then copy `.env.example` to `.env.local`, point `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `EMBEDDING_SERVICE_URL`
and `EMBEDDING_API_KEY` at your services, and run `npm install && npm run build &&
npm run start`. The embedding and PDF services still have to exist: either run the two
containers from `compose.selfhost.yaml` alone, or supply any HTTP service that speaks
`POST /embed` (`GET /health`, bearer auth, 768 dimensions). The embedding worker is
started separately: `npm run worker:embedding:cpu`.
