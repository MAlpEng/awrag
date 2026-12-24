# Basket Retrieval System

**Stand: 24.12.2026.** Neu in diesem Stand: der Ablauf beginnt jetzt bei `authorize` (Key, Scope,
Projektgrenze, 60/min) und nennt jede Stufe einzeln; `page`, `section` und `kind` sind als
Provenienz der Treffer dokumentiert, inklusive der Trennung „Filter im MCP-Tool, nicht in der
Route“.
**Scope:** query-time retrieval as it actually runs (`src/app/api/v1/search/route.ts`, rerank module `src/lib/rag/rerank.ts`, RPCs `hybrid_document_search` / `hybrid_search`)
**Companion:** the write-time half (extraction, summary, chunking, embeddings, `context_prefix`, `page`/`section`/`kind`) is in [`document_upload_pipeline.md`](./document_upload_pipeline.md); the agent-facing surface is in [`mcp-agent-connector.md`](https://awrag.io/connect).

Every claim below was checked against the code on `main` (16.12.2026, Kanten gegen den Edge-Exit
am 20.12.2026 nachgezogen; Stufe 0, Provenienz und `kinds` am 24.12.2026 erneut gegen Code,
Prod-DB und live `POST /api/v1/search`) and against the Prod log
(`/home/deploy-sites/.pm2/logs/awrag-out.log`).
Database statements were checked on 16.12.2026 against the then-Prod DB — the cloud project
`zsuedapttelildqwlhaz`; **seit 20.12.2026 ist die Prod-DB der self-hosted Container
`supabase-awrag-db-1`**, und alle Zahlen, die dort anders lauten, wurden am 22.12.2026 neu gemessen
und tragen dieses Datum. Alles, was sich nicht prüfen ließ, steht als **nicht gemessen** in
[Bekannte Grenzen](#bekannte-grenzen-stand-22122026).

---

## What the system actually does

A search request runs through these steps, one after the other. Each step is named so it can be
searched in the log; nothing here is a summary block.

```
STUFE 0  authorize              Key oder OAuth, Scope, Projekt-Allowlist, 60/min
STUFE 1  query understanding    semantic_queries, HyDE-Snippet, keyword_query, date_range
STUFE 2  query embeddings       ein Vektor je semantischer Query (+ HyDE), 768 Dims
STUFE 3  tsquery bauen          websearch_to_tsquery('simple') || ('german')
STUFE 4  STAGE 1 baskets        Vektor auf summary_embedding, 20 Dokumente, Schwelle 0.3
STUFE 5  STAGE 2 zwei Kanäle    pgvector (embedding <=>) + content_tsv/title_author_tsv
STUFE 6  Fusion                 RRF, k = 60, fehlender Rang trägt 0 bei
STUFE 7  Kandidaten formen      threshold/limit/candidate_limit, 3 Chunks je Dokument, Cut
STUFE 8  Rerank (optional)      hinter RERANK_ENABLED=1, listwise, Ausfall = RRF-Reihenfolge
STUFE 9  Gruppieren + Auswahl   Schwelle je Dokument, Dokument-Deckel = limit
STUFE 10 Provenienz             page / section / kind aus dem RPC in matching_chunks
```

Three things that older versions of this document got wrong and that matter for reading the code:

1. **`limit` is a document cap, not a chunk count.** The chunk pool is controlled by `candidate_limit`.
2. **The brain may not narrow the search.** An empty project selection means all folders. Only the client's `project_ids` narrows, and then unconditionally (`DOC_SCOPE_NARROWING=1` re-enables the brain path, default off).
- **`kinds` is not a parameter of this route.** `searchRequestSchema` has no `kinds` field; the
  `search` tool of the MCP connector filters the finished API response by chunk kind
  (`filterDocsByKinds()` in `src/app/api/v1/mcp/route.ts`, details in
  [`mcp-agent-connector.md`](https://awrag.io/connect) §3.1). The route only normalises the value
  it passes through (`chunkKind()`), it never filters on it — `kind` is a **response** field here,
  a filter only in the tool.

---

## Stufe 0: authorize

`POST /api/v1/search` validates in this order, and everything below this stage runs only after it
passed (`route.ts` lines ~376-434):

| Step | Code | Failure |
|---|---|---|
| `Authorization: Bearer …` present and non-empty | `validateOAuthToken` first, then `validateApiKeyFromDb` | `401` with `WWW-Authenticate: Bearer realm="awRAG API"` |
| Project allowlist of the key against `project_ids` of the request (`resolveAllowedProjectIds()`) | `route.ts:38-50`, `route.ts:485-489` | `403 project not allowed for this key`, **before any embedding is computed** |
| Rate limit per key (API-key calls only) | `checkApiKeyRateLimit(keyId)`, `src/lib/rate-limit.ts` | `429` with `Retry-After` (seconds) |
| Monthly quota of the plan | `getUserSubscription`, `incrementUsage` | `403 Monthly search limit reached (N searches)` — default 100/month |

- **Rate limit:** one process-wide fixed window per `api_keys.id`, default **60 requests/minute**
  from `API_RATE_LIMIT_PER_MIN` (`0` disables it). Calls that arrive with the internal token
  `x-awrag-internal-call` are skipped, so an MCP tool call costs one token, not two.
- **`Retry-After` is the only rate-limit header this API emits.** There are no `X-RateLimit-Limit`,
  `-Remaining` or `-Reset` headers anywhere in the code; a client that waits for them waits forever.
- **OAuth callers are not rate-limited** (`checkApiKeyRateLimit` is only reached in the API-key
  branch), and they carry no project allowlist.
- **Scopes are not checked on this route.** It accepts any valid credential; the public write
  routes (`/api/v1/documents`, `/api/v1/documents/file`) use `authorize(request, 'documents:write')`
  and do enforce scopes. `search` predates that helper.

---

## Laufumgebung (seit 20.12.2026)

Gemessen 22.12.2026 auf `ubuntu-2cpu-8gb-fi-hel2`. Vollständige Betriebsdoku inklusive Restore und
Rollback: [`docs/self-host/README.md`](./self-host/README.md#backup-and-restore).

| Ebene | Wo | Beleg |
|---|---|---|
| App (dieser Suchpfad) | PM2-Prozess `awrag` als Nutzer `deploy-sites`, Code in `/var/www/awrag.io`, Env `/var/www/awrag.io/.env.production.local` | `pm2 list` → `awrag online` |
| DB | self-hosted Supabase unter `/opt/supabase-awrag`, Container `supabase-awrag-db-1`, Postgres 17.6, pgvector 0.8.2 | `docker ps --filter name=supabase-awrag` → 6 Container |
| API-Gateway | `https://api.awrag.io` → nginx → `127.0.0.1:8012` (nicht 8010, das ist der laiers-Stack) | `NEXT_PUBLIC_SUPABASE_URL=https://api.awrag.io` |
| Embedding-Service | Sidecar `127.0.0.1:8011`, `paraphrase-multilingual-mpnet-base-v2`, 768 Dims | `curl -s 127.0.0.1:8011/health` → `model_loaded: true` |
| SQL | `scripts/supabase-sql.sh` (ssh + `docker exec … psql`), **keine Management-API** | Skriptkopf |

- **Es gibt keine Edge Functions mehr.** Kein `functions`-Container, kein `volumes/functions`, kein
  `.env.functions`. Brain, Rerank und Answer sind Node-Module im App-Prozess
  (`src/lib/rag/{query-understand,rerank,answer}.ts`, gemeinsamer Provider `src/lib/ai/provider.ts`).
  Alte Function-URLs antworten mit **404 `{"error":"functions_retired"}`** — Soll-Zustand, kein Ausfall.
- **Das Cloud-Projekt `zsuedapttelildqwlhaz`** ist nur noch Rückfall. Wer diese Kennung in den
  Abschnitten unten liest, liest Messhistorie vom 16.12.2026, nicht den heutigen Prod-Speicher.
- **Ein Deploy ist `deploy-sites awrag`** auf dem Host (git pull → `npm ci` → `npm run build` →
  `pm2 restart awrag` + Sidecars). Kein `supabase functions deploy`, kein `--project-ref`.

---

## Request contract

`POST /api/v1/search`, bearer token (OAuth access token or API key). Schema: `searchRequestSchema`, `route.ts:36-44`.

| Field | Type | Default | Effect |
|---|---|---|---|
| `query` | string, 1..20000 | required | Search text. The embedding input is the brain's first semantic query when the brain answered, else the raw text. |
| `project_ids` | uuid[] | none | The only hard narrowing. Empty or absent means all of the user's projects. Validated against `projects.user_id` before use. |
| `limit` | int ≥ 1 | 10 | **Number of documents returned** (`filteredResults.slice(0, limit)`, `route.ts:906`). Also passed to grouping as chunks-per-document, so it caps chunks per returned document too. The browser extension asks for 8 (`chrome-extension/src/background/index.ts:98`). |
| `threshold` | 0..1 | 0.5 | Client threshold for the vector leg of Stage 2. Overridden by the brain's `broadRetrieval` (→ 0.0) and by a brain failure (→ 0.3). |
| `candidate_limit` | int 1..200 | 30 | Chunk pool size. `matchCount = Math.min(candidate_limit, 100)` (`route.ts:693`), so effectively 30 by default and 100 at the top end. |
| `min_doc_score` | 0..1 | 0.01 | Filter on `max_rrf_score` for a document to survive grouping, used **only when the rerank did not run**. |
| `enable_multi_concept` | boolean | false | Accepted and forcibly set to `false` (`.transform(() => false)`). Multiple embeddings come from the brain's `semantic_queries`, not from this flag. |

---

## Query understanding (the brain)

`understandQuery(query, projectFolderNames)` (`src/lib/rag/query-understand.ts`, bis 20.12.2026 als Edge Function `ragbox-query-understand`), `route.ts:420-435`. It runs before any database work and is treated as advisory:

| Output | Use |
|---|---|
| `targets.semantic_queries[]` | One query embedding per entry. `semantic_queries[0]` becomes `effectiveQuery`. |
| `targets.hyde_snippet` | Appended as one more semantic query. |
| `targets.keyword_query` | Passed as `keyword_query` to Stage 2 (`websearch_to_tsquery` syntax). |
| `targets.keyword_terms[]` + entity aliases | Fallback keyword query when the brain gives no `keyword_query`. |
| `targets.explicit_doc_reference` / `targets.exact_doc_names[]` | Activates the title/author shortcut in Stage 1. |
| `constraints.broadRetrieval` | Lowers both thresholds to 0.0. |
| `constraints.date_range` | Passed as `date_range_param` to both stages (year from metadata, else `created_at`). |
| `constraints.doc_scope[]`, `constraints.project_ids[]` | **Ignored** unless `DOC_SCOPE_NARROWING=1`. The log then says `doc_scope suggestion ignored — searching all projects`. |

If the call throws, the request continues with the raw query (log: `query-understand failed, using raw query`). A brain failure also switches the Stage 2 threshold to 0.3 instead of the client's 0.5.

---

## Stage 1: document baskets

`getRelevantDocuments()`, `route.ts:214-258`. One RPC call per query embedding, results merged by `document_id` keeping the highest `summary_similarity`.

```sql
hybrid_document_search(
  query_embedding vector, user_id_param uuid, similarity_threshold float,
  match_count int, project_ids_param uuid[], date_range_param jsonb,
  explicit_doc_reference text
)
```

| Parameter | Value in the route |
|---|---|
| `similarity_threshold` | 0.3 normally, 0.0 when `broadRetrieval` (`route.ts:505-506`) |
| `match_count` | 20, hard-coded (`route.ts:233`) |
| `explicit_doc_reference` | only when the brain flags an explicit document/title/author reference |

Two legs inside the function:

* **Vector leg**: `1 - (documents.summary_embedding <=> query_embedding) >= similarity_threshold`, requires `document_summary IS NOT NULL` and `summary_embedding IS NOT NULL`.
* **Explicit-reference leg**: `documents.title_author_tsv @@ ref_query` with `ref_query` built from `websearch_to_tsquery('simple', …)` OR'd with `('german', …)`. These rows enter with `similarity = 0.0` and `search_type = 'explicit_reference'`.

The function is `STABLE SECURITY DEFINER` and filters on `user_id`.

**Fallback modes** (`route.ts:665-691`):

| Situation | Mode | Effect |
|---|---|---|
| Every Stage 1 call errored (`baskets === null` for all embeddings) | `fallback` | `document_ids_filter = null`, full chunk search |
| Stage 1 returned 0 documents | `empty` → search mode `full` | same, full chunk search |
| Stage 1 returned ≥ 1 document | `hybrid_basket` | `document_ids_filter = [ids]` |

---

## Stage 2: hybrid chunk search with RRF

`route.ts:711-737`, one `hybrid_search` call per query embedding, then dedupe on `chunk_id`.

```sql
hybrid_search(
  query_text text, query_embedding vector, user_id_param uuid, similarity_threshold float,
  keyword_limit int, match_count int, project_ids_param uuid[], date_range_param jsonb,
  document_ids_filter uuid[], keyword_query text, basket_guarantee boolean
)
```

| Parameter | Value in the route |
|---|---|
| `similarity_threshold` | `0.0` if `broadRetrieval`, `0.3` if the brain failed, else the client's `threshold` (`route.ts:615-619`) |
| `keyword_limit` | 20 (fixed) |
| `match_count` | `Math.min(candidate_limit, 100)` |
| `keyword_query` | brain's `keyword_query`, else built from `keyword_terms` + entity aliases |
| `document_ids_filter` | basket ids, or `null` in full mode |
| `basket_guarantee` | `true` whenever `document_ids_filter` is not null |

**Inside the function:**

* Vector leg: cosine on `document_chunks.embedding`, top `match_count`, threshold applied.
* Keyword leg: `GREATEST(ts_rank(content_tsv, kw_query), ts_rank(title_author_tsv, kw_query)) >= 0.01`, top `keyword_limit`. The `tsquery` is `simple || german` (same pattern as Stage 1).
* Fusion: `rrf = 1/(60 + rank_vector) + 1/(60 + rank_keyword)`, `k = 60`, missing rank contributes 0. `search_type` is `hybrid`, `vector` or `keyword`.
* `basket_guarantee`: every requested document that produced no hit is filled with its **top 5 chunks by cosine** (no threshold), `rrf = 0`, `search_type = 'basket_guarantee'`.
* Final `ORDER BY rrf_score DESC, similarity DESC, keyword_rank DESC, chunk_index` with `LIMIT match_count`.

So the RPC already returns at most `match_count` rows, and the basket-guarantee rows sit at the bottom with score 0.

Every row also carries the chunk provenance from `document_chunks`; the route normalises and passes
them into `matching_chunks` unchanged (`route.ts:959-966`):

| Field | Type in `matching_chunks` | Source | `null` when |
|---|---|---|---|
| `page` | `number \| null` (1-based, integer) | `document_chunks.page`, aus dem Marker `<!-- page: N -->` des PDF-Konverters | Quelle ohne Seiten (DOCX/XLSX/MD/TXT) **und jeder Chunk, der vor dem 23.12.2026 ingestiert wurde** |
| `section` | `string \| null` (roh, mit Markdown-Betonung, Pfad `A > B`) | `document_chunks.section`, letzte Überschrift über dem Chunk | Quelle ohne Überschriften und Altbestand |
| `kind` | `null \| 'text' \| 'table' \| 'code' \| 'heading' \| 'list' \| 'image'` | `document_chunks.kind` | Altbestand (`NULL`) und alles, was nicht in der Sechserliste steht — `chunkKind()` macht daraus `null`, nie einen geratenen Wert |

Gemessen am 24.12.2026 in der Prod-DB (`scripts/supabase-sql.sh`): 36 355 Chunks insgesamt,
davon 1 370 mit `page`, 21 044 mit `section`, 21 222 mit `kind`. Der Altbestand fehlt also real —
ein `null` in der Antwort heißt „nicht vorhanden“, nicht „Seite 1“. Eine Suche gegen ein neu
eingelesenes PDF zeigt es umgekehrt (`Shojaee et al. … .pdf`: 113 von 113 Chunks mit `page`
1…30).

`kind` wird nie gewichtet, nur gefiltert und angezeigt. Der Filter selbst sitzt **nicht** in dieser
Route, sondern im MCP-Tool `search` (siehe oben, Punkt 3).

---

## Candidate shaping (Task #690)

`route.ts:739-769`, in this order:

1. **Dedupe** across embeddings on `chunk_id`.
2. **Per-document cap**: sort by `rrf_score`, keep at most `CANDIDATE_CHUNKS_PER_DOCUMENT = 3` chunks per document (`route.ts:20`).
3. **Global cap**: `cappedResults.slice(0, candidate_limit)`.

Log lines:

```
✂️  [CANDIDATE CAP] 48 → 37 chunks (max 3 per document, 16 documents)
✂️  [CANDIDATE CUT] 48 → 30 chunks (candidate_limit=30)
```

The pool handed to the rerank and to grouping is therefore at most `candidate_limit` chunks and never more than 3 per document, regardless of how many documents Stage 1 found.

---

## Optional listwise rerank (Tasks #691, #692, 6df62f0/f02707d)

Enabled by `RERANK_ENABLED=1`. `route.ts:773-831` (Aufrufstelle), Modul `src/lib/rag/rerank.ts` (330 Zeilen). Bis 20.12.2026 lief das als Edge Function `ragbox-rerank`; der Aufruf ist jetzt ein **direkter Import**, kein HTTP.

| Property | Value |
|---|---|
| Call | `import { rerank } from '@/lib/rag/rerank'` → `await rerank(query, documents)`; kein Netz-Hop, kein Service-Role-Bearer, kein `functions/v1`-Ziel. Body-Form unverändert: `{query, documents: [{id: chunk_id, text: content}]}` |
| Granularity | One score **per chunk**, listwise in a single call. The response is `{order: [{id, score}]}`, sorted descending. |
| Model | `AI_MODEL_ID` des **App-Prozesses** (`/var/www/awrag.io/.env.production.local`, bis 20.12.2026 `.env.functions`). Prod log 20.12.2026: `model=deepseek-ai/DeepSeek-V4.1-Flash-1017-fast`. |
| Request tuning | `temperature: 0`, `max_tokens: 1200`, `reasoning_effort: 'none'`, 20 s timeout (`rerank.ts:39`; die Function hatte 25 s) |
| Payload limits | 40 chunks max, 1500 characters per chunk, 30 000 characters total, query 1000 characters (`rerank.ts:30-33`) |
| Missing ids | Appended at the end with score 0, so every input chunk keeps a position |
| Failure | Any provider error, timeout, non-JSON or missing `order` keeps the RRF order untouched; response `fallback: true` |

Log line on both sides:

```
[RERANK] n=30 ms=1632 fallback=false model=deepseek-ai/DeepSeek-V4.1-Flash-1017-fast
```

`rerankApplied = true` only when the module answered without fallback.

---

## Grouping and document selection

**Grouping** (`groupChunksByDocument()`, `route.ts:113-202`): group by `document_id`, sort by `rrf_score`, keep `chunksPerDocument = limit` chunks per document, compute `max_similarity`, `max_rrf_score`, `max_rerank_score` (max over the kept chunks), merge `document_summary` and `summary_similarity` from the Stage 1 basket map, then fetch `documents.metadata`, `file_size`, `created_at` for the surviving documents.

**Selection** (`route.ts:868-892`):

```ts
effectiveRerankMin = Math.max(RERANK_MIN_SCORE, topRerankScore * RERANK_RELATIVE_MIN_RATIO)   // 0.05 and 0.25
keep = rerankApplied ? doc.max_rerank_score >= effectiveRerankMin
                     : doc.max_rrf_score >= min_doc_score
```

* `RERANK_MIN_SCORE` (env, default 0.05) is the absolute floor, `RERANK_RELATIVE_MIN_RATIO` (env, default 0.25) is the fraction of the best document score.
* If the relative filter would remove every document, all documents are kept and the log says `[RERANK-FILTER] 0 documents at min=…, keeping all N`.
* Without rerank the filter is `min_doc_score` (default 0.01) on `max_rrf_score`, logged as `[MIN-DOC-SCORE]`.

**Document cap**: `filteredResults.slice(0, limit)` (`route.ts:906`), log `[LIMIT] Returning 3 of 11 documents (limit=3)`.

---

## Response

```json
{
  "success": true,
  "data": {
    "query": "…",
    "total_unique_documents": 16,
    "total_chunks": 30,
    "task_instruction": "…",
    "basket_retrieval": {
      "enabled": true,
      "mode": "hybrid_basket",
      "baskets": 27,
      "summaries_included": true,
      "search_type": "hybrid",
      "summary_threshold": 0.3,
      "broad_retrieval": false,
      "candidate_limit": 30,
      "min_doc_score": 0.01
    },
    "results": [
      {
        "document_id": "uuid",
        "document_name": "…pdf",
        "filename": "…",
        "document_summary": "…",
        "summary_similarity": 0.64,
        "max_similarity": 0.72,
        "max_rrf_score": 0.031,
        "max_rerank_score": 0.85,
        "total_matches": 3,
        "project_id": "uuid",
        "project_name": "…",
        "matching_chunks": [
          { "chunk_index": 5, "content": "…", "similarity": 0.72, "keyword_rank": 0.11,
            "rrf_score": 0.031, "rerank_score": 0.85, "search_type": "hybrid",
            "page": 12, "section": "Kapitel A" }
        ],
        "metadata": { "source": "ris", "normalized": { "title": "…" } },
        "file_size": 812345,
        "created_at": "2026-11-02T09:12:00Z"
      }
    ],
    "result_count": 3
  }
}
```

`metadata.basket_retrieval.mode` is `hybrid_basket` (basket), `fallback` (Stage 1 errored) or `empty` (Stage 1 found nothing). `baskets` is the number of basket ids, 0 in full mode. `summaries_included` is a constant `true`, not a measurement of the payload.

Header `X-Total-Count` carries `total_chunks` of the candidate window, not the number of returned documents.

---

## Cutting a real search run apart (log reading)

One request in the Prod log, in order:

```
🧺 [STAGE 1] summary_threshold { summaryThreshold: 0.3, broadRetrieval: false, brain: true }
🎯 [BASKET STAGE 1] Finding relevant documents via vector similarity search { hasExplicitRef: false }
✅ [BASKET STAGE 1] Found 20 relevant documents via hybrid search
🔎 [SEARCH] Mode: basket (27 documents)
✂️  [CANDIDATE CAP] 48 → 37 chunks (max 3 per document, 16 documents)
✂️  [CANDIDATE CUT] 48 → 30 chunks (candidate_limit=30)
[RERANK] n=30 ms=1632 fallback=false model=deepseek-ai/DeepSeek-V4.1-Flash-1017-fast
✂️  [RERANK-FILTER] 15 → 11 documents (relative=0.25, top=0.85 → min=0.2125, floor=0.05)
[LIMIT] Returning 3 of 11 documents (limit=3)
```

Reading order matters: Stage 1 count first (how many baskets), then `Mode`, then the two candidate cuts, then the rerank line, then the selection, then the document cap. A `fallback=true` in the rerank line means the RRF order was used and the selection fell back to `min_doc_score`.

Confirmed live (gemessen 22.12.2026): the log contains 229 `[RERANK-FILTER]` lines with the relative
rule, e.g. `✂️ [RERANK-FILTER] 14 → 7 documents (relative=0.25, top=0.35 → min=0.0875, floor=0.05)`
and the keep-all escape `⚠️ [RERANK-FILTER] 0 documents at min=0.05, keeping all 14`. The same log
shows the fallback path: `[RERANK] docs=10 chars=7297 truncated=false latency_ms=4372 fallback=true
error="AI service returned 529"` → RRF order, selection back on `min_doc_score`.

---

## Limits and thresholds at a glance

| Parameter | Value | Where |
|---|---|---|
| Stage 1 threshold | 0.3 (0.0 on `broadRetrieval`) | `route.ts:505` |
| Stage 1 documents | 20 | `route.ts:233` |
| Stage 2 threshold | client `threshold` (0.5), 0.0 broad, 0.3 brain failure | `route.ts:615-619` |
| Keyword leg | `keyword_limit = 20`, `ts_rank >= 0.01` | `hybrid_search` |
| RRF constant | 60 | `hybrid_search` |
| Candidate pool | `min(candidate_limit, 100)`, default 30 | `route.ts:693` |
| Chunks per document in the pool | 3 | `route.ts:20` |
| Rerank payload | 40 chunks, 1500 chars each, 30 000 total | `rerank.ts:30-33` |
| Rerank timeout | 20 s | `rerank.ts:39` |
| Selection floor | `RERANK_MIN_SCORE` 0.05 | `route.ts:22-27` |
| Selection ratio | `RERANK_RELATIVE_MIN_RATIO` 0.25 | `route.ts:29-34` |
| Non-rerank selection | `min_doc_score` 0.01 on `max_rrf_score` | `route.ts:876` |
| Returned documents | `limit`, default 10, extension 8 | `route.ts:906` |
| Chunks per returned document | `limit` (same value) | `route.ts:861-866` |

Runtime switches live in `/var/www/awrag.io/.env.production.local`: `RERANK_ENABLED`, `RERANK_MIN_SCORE`, `RERANK_RELATIVE_MIN_RATIO`, `CONTEXTUAL_CHUNKS`, `DOC_SCOPE_NARROWING`.

---

## Embedding path (write time, short version)

Not the focus of this document any more; full detail in [`document_upload_pipeline.md`](./document_upload_pipeline.md).

* Extraction → summary (`src/lib/rag/document-summary.ts`, blocking, 50 000 characters in; bis
  20.12.2026 als Edge Function `ragbox-document-summary`) → chunking (markdown-header-aware or 200
  tokens / 20 overlap) → insert chunks with `embedding = null` → enqueue two `embedding_jobs`
  (`summary`, `chunks`).
* Embeddings are **asynchronous**: the workers (`scripts/embedding-worker-*.ts`) write `documents.summary_embedding` and `document_chunks.embedding` and flip `documents.status` to `completed`. The upload request does not wait for them.
* Model `paraphrase-multilingual-mpnet-base-v2`, 768 dimensions (`src/lib/config.ts:12-18`), self-hosted sentence-transformers behind `EMBEDDING_SERVICE_URL`.
* With `CONTEXTUAL_CHUNKS=1` new chunks get a `context_prefix` (file name + summary head + section header, max 600 characters) and the worker embeds `context_prefix + "\n\n" + content`. Stored `content` is unchanged.

---

## Bekannte Grenzen (Stand 22.12.2026)

- **Der Rerank verbessert die Qualität nicht belegt.** Er ist mechanisch live (Logzeilen mit
  `fallback=false` und Modellname), aber derselbe Query-Lauf liefert zwischen zwei Läufen Scores,
  die um bis zu 0,1 schwanken. Für „importance and role of alloys in engineering“ bekamen
  LEBENSLÄUFE 0,35 bis 0,40, einschlägige Fachpapiere 0,05. Der Reranker sortiert in diesem Fall
  also falsch herum. Der Eval-Lauf auf identischen Kontexten ist gleichgerichtet, aber klein und
  nicht signifikant (5 Fragen besser, 0 schlechter, p=0,062) und kostet p95 **+3,6 s** —
  Beleg: `evals/STATUS.md`, `report-latency-rerank-v2.md`. Kein Satz in diesem Dokument bedeutet
  „verbessert die Qualität“.
- **Es gibt eine Golden-Set-Messung, und sie misst Retrieval, nicht Ranking-Feinheiten.**
  Recall@8 = 1,0000 (n=44) auf dem kuratierten Set, Recall@8/MRR@8 = 1,0000/0,8413 (n=25) auf dem
  echten Korpus; Belege `evals/results/v2/A1b.json`, `REAL1.json`. Für einen Reranker ist Recall@8
  das falsche Maß (er sortiert nur innerhalb des Kandidatenfensters um) — dafür nDCG@8 und die
  Rangdifferenz lesen. Brain an: Recall 0,977 → 1,000, Preis MRR 0,928 → 0,891. Einstieg immer
  `evals/STATUS.md`, nie aus dem Gedächtnis zitieren.
- **Stemming-Gewinn auf dem heutigen Korpus = 0 messbar.** 207 Chunks enthalten „pump“, gematcht
  werden mit `simple` wie mit `german` genau 131. Snowball-Deutsch vereinheitlicht nur Flexion;
  `Revision` vs `Revisionierung` bleiben verschiedene Stämme, Komposita werden nicht getrennt.
- **Chunks ohne Embedding: 0** — gemessen **22.12.2026** auf dem self-hosted Stack: 640 Dokumente,
  31 236 Chunks, 0 ohne `embedding`, 0 Dokumente ohne `summary_embedding`. Die 184 offenen Chunks
  waren alle vom hängenden `ecoinvent_3-12_lcia_implementation.pdf`, das gelöscht wurde. Beide Äste
  von `hybrid_search` verlangen weiterhin `embedding IS NOT NULL`, ein künftig fehlschlagender Job
  macht seine Chunks also unsichtbar, und es gibt keinen automatischen Retry (77 `failed`-Zeilen in
  `embedding_jobs` sind Historie).
- **Stage 1 ist auf 20 Dokumente hart begrenzt.** Bei mehr als 20 Kandidaten entscheidet allein die
  Summary-Ähnlichkeit, welche Dokumente überhaupt in den Chunk-Pool kommen können.
- **`basket_guarantee`-Chunks haben `rrf_score = 0`.** Sie werden nur deshalb gezeigt, weil das
  Dokument in der Basket war; im Rerank-Fall können sie die Auswahlschwelle nicht überschreiten.
- **`basket_retrieval.mode` beschreibt nur Stage 1.** Der Wert (`hybrid_basket` / `fallback` /
  `empty`) sagt nichts darüber, wie viele Dokumente Rerank-Filter und Dokument-Cap am Ende übrig
  lassen; dafür ist `result_count` da.
- **Der Brain trägt weiter Kosten für Vorschläge, die nicht angewandt werden** (`doc_scope`,
  `constraints.project_ids`), solange `DOC_SCOPE_NARROWING` aus ist — aktuell in der App-Env
  `DOC_SCOPE_NARROWING=0`.

---

## Version History

### v2.2 (2026-12-24), Authorize-Stufe und Provenienz
- **Stufe 0 `authorize`** als eigener Abschnitt: Key/OAuth, Projekt-Allowlist (`resolveAllowedProjectIds`),
  60/min je Key aus `API_RATE_LIMIT_PER_MIN`, `Retry-After` als einziger Limit-Header, Scope-Prüfung
  bewusst nicht auf dieser Route.
- **Ablauf in elf benannten Stufen** statt eines Sammelblocks (authorize → Brain → Embeddings →
  tsquery → Stage 1 → zwei Kanäle → Fusion → Kandidaten → Rerank → Auswahl → Provenienz).
- **`page`/`section`/`kind`** als Tabelle mit Typ, Herkunft und `null`-Fällen; Zahlen zum Altbestand
  am 24.12.2026 in der Prod-DB gemessen (36 355 Chunks, 1 370 mit `page`).
- **`kinds` ist kein Parameter dieser Route** — der Filter sitzt im MCP-Tool `search`; der
  Widerspruch zur Auftragsnotiz ist damit aufgelöst.
- Schreibweg (`add_markdown`, `add_file`) als Verweis auf
  [`mcp-agent-connector.md`](https://awrag.io/connect) und [`document_upload_pipeline.md`](./document_upload_pipeline.md);
  Grenzen dort: **4 MB** dekodiert je `add_file`-Aufruf, **50 MB** per Multipart-Upload
  (`MAX_AGENT_UPLOAD_MB`).

### v2.1 (2026-12-22), Betriebsumzug auf self-hosted Supabase
- **Laufumgebung** als eigener Abschnitt: Prod ist der self-hosted Stack `api.awrag.io` (Container
  `supabase-awrag-db-1`, Postgres 17.6, pgvector 0.8.2), das Cloud-Projekt `zsuedapttelildqwlhaz`
  nur noch Rückfall, keine Edge Functions mehr, SQL über `scripts/supabase-sql.sh`.
- **Zahlen neu gemessen** statt aus der Cloud-Ära weitergetragen: 640 Dokumente, 31 236 Chunks,
  0 ohne Embedding, 0 Dokumente ohne `summary_embedding`.
- **Relative Rerank-Schwelle ist live belegt** (229 `[RERANK-FILTER]`-Zeilen mit `relative=0.25` im
  Prod-Log), der offene Punkt „deployt, aber nicht beobachtet“ ist gestrichen.
- **„Es gibt keine Golden-Set-Messung“ war falsch** und ist durch die tatsächlichen Zahlen aus
  `evals/STATUS.md` ersetzt (Recall@8 1,0000 kuratiert / 1,0000 echt, MRR@8 0,8413 echt).
- Summary-Modulpfad statt Function-Name im Embedding-Abschnitt.

### v2.0 (2026-12-16), Ist-Stand documentation
- Retrieval path rewritten against code, Prod DB and Prod log: `limit` as document cap, `candidate_limit` as chunk pool (`9536d86`, `8257bd0`), 3 chunks per document (`f855c2f`), listwise rerank (`6df62f0`, `f02707d`), rerank-score selection with absolute plus relative floor (`a3481a7`), `doc_scope` neutralised (`2c0936d`), bilingual full-text index (`20261214_*`).
- Removed claims that no longer held: `summary_similarity_search` as the Stage 1 RPC, category hard filter (`include_doc_categories`, removed in `a4634da`), mode labels `basket`/`full`, `summaries_included` as a measurement, blocking embeddings in the upload path, Claude 3.5 Haiku and Cohere model references.
- Added log-reading section and honest limits.

### v1.2 (2026-01-14), Infrastructure Update
- Self-hosted sentence-transformers (768-dim) replaced Cohere (1024-dim), HNSW indexes rebuilt.

### v1.0 (2026-01-08), Production Release
- Per-document top-K architecture (Task #342), fallback for empty Stage 1 (Task #341), summary token limit 600 (Task #340), summaries in the API response (Task #331), two-stage retrieval (Task #330).

Historical entries for v0.5 to v0.9b (Tasks #316 to #339) described the Cohere/Claude era. They are kept as history only and no longer describe the running system; see `die interne Task-Historie` for the original entries.

---

## Maintenance

Update this document when any of the following changes: `searchRequestSchema`, `CANDIDATE_CHUNKS_PER_DOCUMENT`, `matchCount` calculation, the rerank call or its module limits (`src/lib/rag/rerank.ts`), the selection filter (`RERANK_MIN_SCORE`, `RERANK_RELATIVE_MIN_RATIO`, `min_doc_score`), the `slice(0, limit)` document cap, or either RPC (`hybrid_document_search`, `hybrid_search`).

Rule of thumb: if a number in this document appears in the code, quote the file and line, not only the value. And never carry a quality claim into this document without a measurement behind it.
