# Troubleshooting a first start

The five failures below are the ones that actually happen between
`docker compose up -d --build` and the first successful upload. Read the log first, in
this order:

```bash
docker compose -f compose.selfhost.yaml ps
docker compose -f compose.selfhost.yaml logs --tail 80 migrate
docker compose -f compose.selfhost.yaml logs --tail 80 <service>
```

Each section: what you see, why, what to do, how to confirm it is fixed.

---

## 1. A port is already in use

**What you see.** `up -d` ends with an error like:

```
Error response from daemon: … failed to bind host port 127.0.0.1:8011/tcp: address already in use
```

The stack then runs partially: the container whose port failed is not started, and
anything `depends_on` it stays out too.

**Why.** Something on the host already listens on that port. The stack uses 3000 (app),
8000 (gateway), 8011 (embedding), 8001 (PDF converter) and 5432 (Postgres), all on
`127.0.0.1`. A previous awRAG stack that was never removed (`down` without `-v` leaves
containers if they were started with another project name), a local Postgres, or any
other service can own one of them.

**What to do.**

```bash
ss -ltnp | grep -E ':(3000|8000|8011|8001|5432)\b'     # who owns the port
docker ps -a --format '{{.Names}}\t{{.Ports}}'          # leftovers from an earlier try
```

Either stop the other service, or move awRAG: the ports are variables in `.env`
(`APP_PORT`, `SUPABASE_PUBLIC_PORT`, `EMBEDDING_PORT`, `PDF_CONVERTER_PORT`,
`POSTGRES_HOST_PORT`). If you change a port, `docker compose … up -d` recreates the
affected containers; a port only in `.env` does not need a rebuild.

**Confirm.** `docker compose -f compose.selfhost.yaml ps` shows every service `running`
(or `exited (0)` for `migrate`) and `ss -ltnp` shows the ports bound by Docker.

---

## 2. A variable in `.env` is missing

**What you see.** The command fails before anything starts:

```
error while interpolating services.db.environment.POSTGRES_PASSWORD:
required variable POSTGRES_PASSWORD is missing a value: POSTGRES_PASSWORD fehlt in .env
```

**Why.** `compose.selfhost.yaml` marks the secrets as required (`${VAR:?…}`), so a
missing value is a hard stop instead of a container that starts with an empty password
and fails later with 401 or `password authentication failed`.

Two common causes: `.env` was never created (`./scripts/selfhost-init-env.sh`), or the
file is in the wrong place — compose reads `./.env` next to the compose file, not
`.env.local`, and not a file in another directory.

**What to do.**

```bash
ls -l .env                                  # must exist, mode 600
./scripts/selfhost-init-env.sh              # only if .env is absent; never overwrites
grep -E '^(POSTGRES_PASSWORD|JWT_SECRET|EMBEDDING_API_KEY|SUPABASE_SERVICE_ROLE_KEY)=' .env | cut -d= -f1
```

The four lines must exist and be non-empty. `SUPABASE_ANON_KEY` and
`SUPABASE_SERVICE_ROLE_KEY` are *derived* from `JWT_SECRET`; if you set `JWT_SECRET` by
hand and left them empty, login fails with 401 even though nothing else complains.
Re-run the init script with `--force` only on a fresh instance — it overwrites the
database password the volumes were initialised with.

**Confirm.** `docker compose -f compose.selfhost.yaml config -q` exits 0 (it prints
nothing) and `config | grep -c 'SUPABASE_SERVICE_ROLE_KEY'` is non-zero.

---

## 3. The migration container fails

**What you see.** `migrate` exits non-zero, the app never starts
(`depends_on: service_completed_successfully`), and the log ends at one file:

```bash
docker compose -f compose.selfhost.yaml logs --tail 80 migrate
```

Four causes, in order of likelihood:

| Log line | Cause | Fix |
|---|---|---|
| `FEHLER: mehrdeutige RPCs gefunden: hybrid_search=2` | The manifest did not cover a file, so an older `CREATE OR REPLACE` with another argument list was replayed | `supabase/selfhost/baseline-manifest.txt` must list every migration contained in `20260101_base_schema.sql`; the runner fails on purpose instead of leaving a silently broken search |
| `type "public.vector" does not exist` | pgvector is not installed in schema `public` (the migrations write `public.vector(768)`) | `supabase/selfhost/init/96-vector.sql` runs only on an empty data directory; on an existing volume run `create extension if not exists vector` in `public` and re-run `migrate` |
| `FEHLER: public.documents existiert, aber public.schema_migrations ist leer` | The data volume already holds an awRAG schema from before the runner existed (or someone applied SQL by hand) | Not a bug in the runner: it refuses to replay into a live database. Either continue applying the missing files by hand, or start from an empty volume |
| `WARN <file> ist gebucht, Datei weicht ab (Pruefsumme)` | You edited an already applied migration | Do not edit applied files. Add a new migration; the warning is informational, the runner continues |

If the log line instead comes from the `auth` or `storage` container
(`must be owner of function uid`, `password authentication failed for
"supabase_storage_admin"`), see the table at the end of this file: the migrate runner
repairs both ownership and role memberships on every run, so one `run --rm migrate` on
an existing volume is usually the whole fix.

**Confirm.** `docker compose -f compose.selfhost.yaml run --rm migrate` ends with
`==> fertig: 0 angewendet, … uebersprungen` and prints `dokumente=0` (or your count).

---

## 4. The embedding service is down or refuses

**What you see.** The upload succeeds, but the document stays at `processing` forever,
and the worker logs repeat one of:

```
Failed to generate embeddings: Embedding service error: 401 - …
Failed to generate embeddings: fetch failed
Embedding request timeout (30s exceeded)
Embedding dimension 1024 != 768
```

Search behaves the same way: queries need a query embedding, so every request fails or
falls back.

**Why.** The app and the worker talk to the embedding service over HTTP
(`EMBEDDING_SERVICE_URL`, in this stack `http://127.0.0.1:8011`) and authenticate with
`EMBEDDING_API_KEY` as a bearer token. Four things go wrong:

1. The container is not up or still loading the model — the first start downloads or
   loads weights, and the healthcheck has a 60 s start period and 20 retries.
2. `EMBEDDING_API_KEY` in `.env` differs from the key the container was started with
   (the container reads the same `.env`, so this only happens after a hand edit) → 401.
3. The port in `EMBEDDING_SERVICE_URL` points at something else. Port 8000 is the
   Supabase gateway in this stack, not the embedding service.
4. `EMBEDDING_PROVIDER=openai` but `OPENAI_BASE_URL` / `OPENAI_API_KEY` are unset, or
   the provider returns another dimension than 768 — the client refuses anything else,
   because `document_chunks.embedding` is `vector(768)`.

**What to do.**

```bash
curl -s localhost:8011/health          # {"status":"healthy","model_loaded":true}
docker compose -f compose.selfhost.yaml logs --tail 50 embedding
docker compose -f compose.selfhost.yaml restart embedding worker app
```

The app requires exactly `status == "healthy"` **and** `model_loaded == true`; a
200 answer with `model_loaded: false` still means "not ready". After a provider switch,
existing vectors are stale — set `embedding = null` for the affected chunks and re-run
the worker, otherwise queries compare two different vector spaces.

**Confirm.** Upload a small text file and watch the worker log until the chunk insert
lands (`docker compose … logs -f worker`), then search for a word from that file.

---

## 5. Storage returns 400, or the document never gets parsed

**What you see.** One of:

```
POST /storage/v1/object/ragbox-docs/<uid>/file.pdf  400
new row violates row-level security policy
Bucket not found
Failed to download file from storage
```

The upload either fails immediately in the browser, or the row appears and the document
stays at `processing` because the upload processor cannot read the file back.

**Why.** Upload goes through the Storage API with the user's JWT, not with the service
role. Three prerequisites must be true, and each fails differently:

| Prerequisite | Created by | Symptom when missing |
|---|---|---|
| Bucket `ragbox-docs` exists | `supabase/migrations/20261222_selfhost_storage_bucket.sql` | `Bucket not found` |
| `storage.objects` has policies for `authenticated` limited to the user's own folder | `supabase/migrations/20261220_storage_ragbox_docs_rls.sql` | `new row violates row-level security policy` / 400 |
| `supabase_storage_admin` may `SET ROLE authenticated` | init script `99-roles.sql` + migrate runner grants | `permission denied to set role "authenticated"` |

RLS is active on `storage.objects` and, without policies, the table grants nothing —
service-role requests bypass RLS, so an admin test that uploads with the service key
does not prove that a user upload works.

**What to do.**

```bash
# was the migration applied?
docker compose -f compose.selfhost.yaml exec -T db psql -U postgres -d postgres -Atc \
  "select filename from public.schema_migrations where filename like '%storage%'"

# bucket and policies present?
docker compose -f compose.selfhost.yaml exec -T db psql -U postgres -d postgres -Atc \
  "select id from storage.buckets where id='ragbox-docs'"
docker compose -f compose.selfhost.yaml exec -T db psql -U postgres -d postgres -Atc \
  "select count(*) from pg_policies where schemaname='storage' and tablename='objects'"
```

The last count must be greater than zero. If the migrations are missing, run
`docker compose -f compose.selfhost.yaml run --rm migrate` and check its log.

**Confirm.** With a user JWT (from the browser session or a login call), uploading to
`/storage/v1/object/ragbox-docs/<user-id>/test.txt` returns 200, and the same request
to another user's folder returns 400.

---

## Failures seen during the first real start (already fixed)

These were found by actually running the stack, and the fixes are in the repository. If
one of them reappears, the init scripts or the runner did not execute — most often
because an existing data volume skipped `docker-entrypoint-initdb.d`.

| Symptom | Cause | Where it is fixed |
|---|---|---|
| `auth` restarts in a loop, `must be owner of function uid` | GoTrue replaces `auth.uid()` at start and must own it; the image creates it as `postgres` | `supabase/selfhost/init/97-auth-ownership.sql`, and every `migrate` run |
| `storage` restarts in a loop, `password authentication failed for "supabase_storage_admin"` | role passwords are set only on an empty data directory | `supabase/selfhost/init/99-roles.sql`; on a reused volume set it again with `ALTER USER … WITH PASSWORD` |
| Upload 400 `permission denied to set role "authenticated"` | `supabase_storage_admin` has no memberships in the image | init script and `migrate` grants |
| REST 404 `Could not find the table 'public.projects' in the schema cache` | PostgREST caches the schema | the runner sends `NOTIFY pgrst, 'reload schema'` at the end |
| Build fails: `Cannot find module 'tailwindcss'` | a production `NODE_ENV` in the build stage drops devDependencies | `Dockerfile` runs `npm ci` without `NODE_ENV` |
| `storage` healthcheck red while the service is up | `localhost` resolves to `::1` in the container, the service listens on IPv4 | healthchecks use `127.0.0.1` |

## Two more that are easy to misread

**Search returns 401 / "Authentication failed" although the login works.** The search
RPCs call `crypt()` from the `extensions` schema. PostgREST must search `public,extensions`
(`PGRST_DB_EXTRA_SEARCH_PATH` in `compose.selfhost.yaml`); with only `public` on that
path every RPC fails with `42883 function crypt(text, text) does not exist` and the API
answers 401 on every search. If you replaced the gateway or the REST service by hand,
put the setting back.

**You changed a `NEXT_PUBLIC_*` value and nothing happened.** Those values are compiled
into the browser bundle at build time. Rebuild the app image and recreate the container:
`docker compose -f compose.selfhost.yaml build app && docker compose -f compose.selfhost.yaml up -d`.

## Not a bug: "the documents do not answer the question"

Every search returns documents; there is no "no match" state in the retrieval path. The
refusal comes from the answer layer when the retrieved chunks do not contain the answer
(for example because they are bibliography lines). Check the chunks before tuning
thresholds. The measured behaviour and the eval setup are described in
[`../../evals/README.md`](../../evals/README.md).
