# Document Upload Pipeline — Full Reference

Complete end-to-end documentation of the RAGBox document upload pipeline, from file ingestion to chunk storage, embedding, and in-app markdown display. Covers all supported file types: PDF, DOCX, MD, TXT, XLSX/XLS/CSV.

**Stand: 24.12.2026.** Neu in diesem Stand: Chunk-Art `kind` (Ableitung, Speicherung, Wirkung auf
die Chunkzahl), der Back-Matter-Filter nach dem **letzten** Abschnittspfad-Glied inklusive
Nummerierungs-Strip und `AWRAG_DROP_REFERENCES`, die Embedding-Batchgrößen gegen die beiden
nginx-Grenzen (25 schreibend, 40 lesend) und die drei Statuswerte von `documents.status`.

This is the **write-time** half of the system. Query-time behaviour (candidate pool, RRF, rerank, document cap) lives in [`basket-retrieval.md`](./basket-retrieval.md); the agent-facing surface (MCP tools, `add_markdown`, `add_file`) in [`mcp-agent-connector.md`](https://awrag.io/connect). Every statement below was checked against code, Prod database or Prod log (16.12.2026, Edge-Exit nachgezogen am 20.12.2026); Zahlen, die sich mit dem Umzug auf den self-hosted Stack geändert haben, wurden **22.12.2026** neu gemessen und tragen dieses Datum, der Ingest-Stand vom **24.12.2026** ebenso. Was sich nicht prüfen ließ, steht als nicht gemessen in [Bekannte Grenzen](#bekannte-grenzen-stand-22122026) at the end. Line numbers refer to the 16.12.2026 tree; the places touched by the edge exit were re-checked 20.12./22.12.2026 and are marked where they moved.

---

## Laufumgebung (seit 20.12.2026)

Gemessen 22.12.2026 auf `ubuntu-2cpu-8gb-fi-hel2`. Betriebsdoku inklusive Restore/Rollback:
[`docs/self-host/README.md`](./self-host/README.md#backup-and-restore).

| Ebene | Wo | Beleg |
|---|---|---|
| App (dieser Pfad) | PM2-Prozess `awrag` als `deploy-sites`, Code `/var/www/awrag.io`, Env `/var/www/awrag.io/.env.production.local` | `pm2 list` → `awrag online` |
| DB | self-hosted Supabase `/opt/supabase-awrag`, Container `supabase-awrag-db-1`, Postgres 17.6, pgvector 0.8.2 | `docker ps --filter name=supabase-awrag` → 6 Container |
| Storage | derselbe Stack (`supabase-awrag-storage-1`), Bucket `ragbox-docs`; auf dem Host 1,6 GB / 1 189 Dateien (20.12.2026) | `du -sh /opt/supabase-awrag/volumes/storage` |
| API-Gateway | `https://api.awrag.io` → nginx → `127.0.0.1:8012` | `NEXT_PUBLIC_SUPABASE_URL=https://api.awrag.io` |
| PDF-Sidecar | `127.0.0.1:8001`, pymupdf4llm | `curl -s 127.0.0.1:8001/health` → `{"status":"ok"}` |
| Embedding-Sidecar | `127.0.0.1:8011`, `paraphrase-multilingual-mpnet-base-v2`, 768 Dims | `curl -s 127.0.0.1:8011/health` → `model_loaded: true` |
| SQL | `scripts/supabase-sql.sh` (ssh + `docker exec … psql`), **keine Management-API** | Skriptkopf |

- **Die Edge Functions sind weg** (seit 20.12.2026): kein `functions`-Container, kein
  `volumes/functions`, kein `.env.functions`. Die Summary läuft als Node-Modul
  `src/lib/rag/document-summary.ts` im App-Prozess, der Provider ist `src/lib/ai/provider.ts`.
  Alte Function-URLs antworten mit **404 `{"error":"functions_retired"}`** — Soll-Zustand.
- **Das Cloud-Projekt `zsuedapttelildqwlhaz`** ist nur noch Rückfall. Messungen, die dort entstanden
  sind, stehen in den Tabellen unten weiter mit Datum 16./17.12.2026.
- **Deploy ist `deploy-sites awrag`** auf dem Host (git pull → `npm ci` → `npm run build` →
  `pm2 restart awrag` + Sidecars). Kein `supabase functions deploy`, kein `--project-ref`.

---

## Pipeline Overview

```
Upload → Text Extraction → Markdown Persistence → Document Summary → Chunking → Chunk Storage → Embedding Jobs → Async Workers → Completed
                                                                              ↘ Rollback on failure
```

| Stage | What happens | Key file/location |
|---|---|---|
| **1. Text Extraction** | Downloads file from Supabase Storage, routes by extension to the appropriate extractor. Persists markdown representation for all file types (see Markdown Persistence below). | `upload-processor.ts:84–148` |
| **2. Document Summary** | Sends extracted text (capped at 50k chars) to the summary module `src/lib/rag/document-summary.ts` (`summarizeDocument()`, bis 20.12.2026 als Edge Function `ragbox-document-summary`), gets back summary + structured metadata (`title`, `authors`, `year`, `journal`, `doi`, `tags`, `doc_category`). No HTTP hop; the module answers with an extractive fallback (`fallback:true`) instead of failing, so the upload continues. | `upload-processor.ts:150–192` |
| **3. Chunking** | Formats with markdown structure (PDF, DOCX, MD, XLSX/XLS/CSV) get markdown-header-aware chunking when headers detected; otherwise token-based fallback. Plain formats (TXT) always use token-based. Reference/bibliography sections are skipped (Task #534). | `upload-processor.ts:194–252` |
| **4. Update Document** | Writes `document_summary` + structured metadata (if available) to `documents` table. | `upload-processor.ts:255–287` |
| **5. Chunk Storage** | Inserts chunks in batches of 100 into `document_chunks` (with `embedding: null`), validates 100% preservation. Writes `context_prefix` per chunk when `CONTEXTUAL_CHUNKS=1` (see Chunk Context Prefix below) and the provenance columns `page` (PDF only) and `section` (see Chunk Provenance below). | `upload-processor.ts:289–404` |
| **6. Embedding Jobs** | Enqueues two async jobs via `enqueueEmbeddingJob()`: one for the summary embedding, one for all chunk embeddings. Workers process asynchronously and update status to `completed`. | `upload-processor.ts:406–448` |
| **Rollback** | On any failure: deletes chunks → deletes storage file(s) → deletes document record. Full cleanup in both the Stage 5 catch and the outer catch. | `upload-processor.ts:450–522` / `527–588` |

---

## Stage 1: Text Extraction by File Type

The pipeline routes extraction based on file extension, determined from `storagePath.split('.').pop()?.toLowerCase()`.

### Extraction Methods

| File Type | Primary Extractor | Fallback | Output Format |
|---|---|---|---|
| **PDF** | `extractTextFromPDFOnly()` → pymupdf4llm sidecar (`use_layout=True`) | `extract_text_with_fitz()` (`fitz.Page.get_text(sort=True)`) on image-placeholder content | Layout-aware markdown |
| **DOCX** | `extractMarkdownFromWordWithPandoc()` (Pandoc) | `extractTextFromDOCXOnly()` (mammoth) | Rich markdown / plain text |
| **MD** | `extractTextFromTextOnly()` (raw UTF-8 read) | None | Original markdown content |
| **TXT** | `extractTextFromTextOnly()` (raw UTF-8 read) | None | Plain text |
| **XLSX/XLS/CSV** | `extractTextFromExcelOnly()` | None | Markdown tables (`## SheetName` headers + `\| col \| col \|` syntax) |

### DOCX Extraction — Pandoc Pipeline (Tasks #513, #514)

**Task #513** introduced `extractMarkdownFromWordWithPandoc()` as a standalone utility in `src/lib/utils/pandoc-extraction.ts`. **Task #514** wired it into the live upload pipeline.

**How it works:**

1. Write buffer to a temp file (named with `crypto.randomUUID()`)
2. Run `pandoc` via `child_process.execFile` (not `exec` — no shell interpretation, eliminates injection vectors)
3. Read markdown output, clean up temp files in `finally` block
4. On Pandoc failure (e.g. not installed on host): fall back to `extractTextFromDOCXOnly()` (mammoth `extractRawText()`) with a warning log

**Robustness details:**

- `execFile` (not `exec`) — no shell interpretation
- Temp files use `crypto.randomUUID()` — no predictable paths
- `finally` block cleans up both input and output temp files; individual `try/catch` per `unlink`
- 60-second timeout on Pandoc execution
- Extension validated before any filesystem or process work (only `.docx` / `.doc` allowed)

**.doc support:** Best-effort. Pandoc can read `.doc` but requires external tools (AbiWord or LibreOffice). `.docx` works with Pandoc alone.

**Utility functions in `pandoc-extraction.ts`:**

- `extractMarkdownFromWordWithPandoc(buffer: Buffer, originalName: string): Promise<string>` — Main extraction
- `isPandocAvailable(): Promise<boolean>` — Preflight check; runs `pandoc --version` with 5s timeout

**Pre-flight check is NOT used per-upload.** Per spec, no `isPandocAvailable()` call on every upload; the try/catch fallback is sufficient.

### .MD Extraction (Task #515)

`.md` files use `extractTextFromTextOnly()` which returns raw UTF-8 content — the file is already valid markdown. No conversion needed.

---

## Markdown Persistence (Task #512 + #514 + #515)

Every uploaded document — regardless of file type — gets a `markdown_path` set on the `documents` table record. This ensures the markdown representation is always available for in-app display, re-chunking, and debugging.

### Two-Branch Logic

| Branch | File types | Behavior |
|---|---|---|
| **Original is markdown** | `.md` | `markdown_path = storagePath` (the original uploaded file). No redundant re-upload to Storage. |
| **Converted/generated markdown** | PDF, DOCX, TXT, XLSX, XLS, CSV | Compute `markdownStoragePath` by replacing the original extension with `.md` (e.g. `report.pdf` → `report.md`). Upload `extractedText` as UTF-8 `.md` file to `ragbox-docs` bucket with `upsert: true`. On success: set `markdown_path = markdownStoragePath`. On failure: log warning, do not block pipeline. |

> **Storage-Schreibzugriffe hängen an den RLS-Policies von `storage.objects`.** Auf dem self-hosted
> Stack hatte `storage.objects` am 20.12.2026 RLS aktiv, aber **null** Policies: jeder Upload über die
> Webapp scheiterte, und der Fehler sah wie „Object not found" aus, nicht wie 403 — der Storage-Client
> meldet den RLS-Verstoß als fehlendes Objekt. Fix:
> `supabase/migrations/20261220_storage_ragbox_docs_rls.sql` (4 Owner-Policies, Prädikat
> `(storage.foldername(name))[1] = auth.uid()::text`). Nach jedem Storage-Restore prüfen:
> `select count(*) from pg_policies where schemaname='storage'` muss > 0 sein. Service-Role umgeht RLS
> und verdeckt die Lücke bei Admin-Tests.

### Per-File-Type Markdown Quality

| File Type | Markdown quality | Notes |
|---|---|---|
| **PDF** | High — layout-aware markdown from pymupdf4llm sidecar | Headers, tables, lists, formatting preserved. Cleanup via `ftfy` + `normalize_arabic_text()` (NFKC for RTL/script text) + `clean_extracted_markdown()` (Task #509, #645). Falls back to `fitz.get_text(sort=True)` when sidecar produces only image placeholders (Task #645). |
| **DOCX (Pandoc)** | High — rich markdown from Pandoc | Preserves headings, lists, emphasis, tables. Best-case path. |
| **DOCX (mammoth fallback)** | Low — unstructured plain text | `mammoth.extractRawText()` produces no markdown structure. Falls back when Pandoc is unavailable. |
| **MD** | Exact — original file content | No conversion; the uploaded file IS the markdown. |
| **TXT** | Low — raw plain text | No markdown structure. The `.md` artifact is just the raw text with a `.md` extension. |
| **XLSX/XLS/CSV** | Good — markdown tables | `extractTextFromExcelOnly()` outputs `## Sheet: <name>` headers + `| col | col |` table syntax, so `.md` artifacts are well-structured. Also eligible for markdown-header-aware chunking for XLSX/XLS sheets. |

### Database Column

- Column: `markdown_path` (type: `text`, nullable) on `documents` table
- Added in Task #503 as a dedicated column (replaced the earlier `metadata` jsonb approach)
- Not to be confused with the old `merge_document_metadata` RPC which was dropped entirely

---

## Stage 3: Chunking

### Chunking Method Selection

```
if (isPDF || isDOCX || isMD || isExcel):
    if /#{2,}\s+/ test passes → chunkMarkdownByHeaders() → "markdown-header-aware"
    else → chunkTextByTokens() → "token-based"
else (TXT):
    chunkTextByTokens() → "token-based"
```

| File Type | Potential chunking method | Decision factor |
|---|---|---|
| **PDF** | Markdown-header-aware or token-based | Markdown headers present? (from pymupdf4llm) |
| **DOCX** | Markdown-header-aware or token-based | Markdown headers present? (from Pandoc or mammoth) |
| **MD** | Markdown-header-aware or token-based | Markdown headers present? (from original file) |
| **XLSX/XLS/CSV** | Markdown-header-aware or token-based | `## Sheet: <name>` headers present? (always for XLSX/XLS; CSV has no headers so falls back) |
| **TXT** | Token-based only | Never has markdown structure |

### Token-Based Parameters

- `maxTokens`: 200
- `overlapTokens`: 20
- `modelEncoding`: `cl100k_base`
- `enableDiagnostics`: true
- `enableProgressiveProcessing`: true
- `strictValidation`: true

### Markdown-Header-Aware Chunking

Uses `chunkMarkdownByHeaders()` from `src/lib/utils/markdown-chunking.ts`. Preserves section headers as metadata on each chunk. Has a 2000-char cap per chunk.

#### Chunk Provenance: `page`, `section` and `kind`

Each chunk stores where it came from (migrations `20261225_chunk_provenance.sql` and
`20261227`/`20261228` for `kind`). All three columns are checked in the Prod DB
(`information_schema.columns`, 24.12.2026) and delivered by both search RPCs:

| Column | Type | Source | Value | `NULL` for |
|---|---|---|---|---|
| `document_chunks.section` | `text` | last markdown heading path seen above the chunk (`A > B`), **raw**, markdown emphasis kept | `null` when the source has no headings |
| `document_chunks.page` | `integer` | `<!-- page: N -->` marker the PDF converter writes before every page (both `pymupdf4llm` and the `fitz` fallback) | 1-based page number | DOCX/XLSX/MD/TXT **and every chunk ingested before 2026-12-23** |
| `document_chunks.kind` | `text` | derived from markdown syntax by the chunker: `text`, `table`, `code`, `heading`, `list`, `image` | the block's kind | chunks ingested before the kind deploy |

A chunk never spans a page boundary — a new page marker closes the running chunk — so the stored page number holds for the whole chunk. Markers are stripped before the text reaches `content`/`context_prefix`/the embedding.

**Seitenmarker des Konverters.** `services/pdf_converter/main.py` schreibt vor jede Seite des
Ergebnisses die Zeile `<!-- page: N -->` (`page_marked_markdown()`, 1-basiert), sowohl auf dem
`pymupdf4llm(page_chunks=True)`-Weg als auch im `fitz`-Fallback (`extract_text_with_fitz()`). Der
Rückgabewert von `POST /convert` ist `{markdown, page_count}`; die Marker sind der einzige
Seitenhinweis, den der Chunker hat. Am 24.12.2026 belegt: 15 Seiten → 15 Markerzeilen → 15 Seiten
im Markdown (5,2 s).

**Nur für neue Dokumente.** `page`, `section` und `kind` entstehen beim Chunken. Ein Re-Parse der
Originale wäre eine eigene Karte — es gibt **keinen Backfill**. Prod-Stand 24.12.2026:
36 355 Chunks, davon 1 370 mit `page`, 21 044 mit `section`, 21 222 mit `kind`. Alles ohne Wert
ist Altbestand und in der Suche als `null` sichtbar; ein Re-Ingest über
`scripts/reingest-from-markdown.ts` füllt die Spalten für ein Dokument neu.

#### Chunk-Art `kind` — aus der Syntax, nicht aus einem Modell

`buildBlocks()` in `markdown-chunking.ts` gruppiert die Zeilen einer Sektion zu Blöcken **einer**
Art und der Chunker schneidet bei jedem Artenwechsel:

| Art | Erkennung |
|---|---|
| `code` | Zaunzeilen ```` ``` ```` / `~~~`; innerhalb des Zauns ist nichts anderes eine Überschrift |
| `table` | zwei aufeinanderfolgende Zeilen, die mit `\|` beginnen |
| `heading` | Überschriftenzeilen, wenn die Sektion keinen Inhalt mehr hat; sonst wandert die Überschrift in den Folgeblock und nimmt dessen Art an |
| `list` | `-`, `*`, `+` oder `1.` am Zeilenanfang |
| `text` | alles andere |

- **Folge für Zahlen, die vor einem Qualitätsurteil gemessen werden müssen:** die Chunkzahl steigt
  an Markdown-Dokumenten um Faktor 3–4, die mittlere Chunk-Länge fällt (Beispiel
  `basket-retrieval.md`: 24 → 93 Chunks).
- **Tabellen bleiben eine Einheit:** ein Tabellenblock wird bis 4000 Zeichen als **ein** Chunk
  ausgegeben (kein Riss an einer Seitenmarkerzeile, Seite = erste Zeile); darüber wird nur an
  Zeilen geteilt und die Kopfzeile in jedem Teil wiederholt. Andere Arten werden bei 2000 Zeichen
  an Absatzgrenzen geteilt.
- Reine Überschriftsblöcke ohne Folgeinhalt bleiben `heading`; geht Inhalt weiter, verschwinden sie
  im Folgeblock. `kind` wird nur gefiltert und angezeigt, nie gewichtet.

#### Skipped Sections — Back-Matter (Stand 24.12.2026)

Reference and bibliography sections are **skipped during chunking** — their content is never chunked or embedded. Before the fix the comparison ran against the **whole** section path; because `section` reads `**Paper** > **6 References**`, the label never matched and 75 chunks in 7 documents consisted only of citation lines, winning top-k retrieval.

The check runs on the **last path segment only** (`lastSectionLabel()` in `markdown-chunking.ts`):

```
split('>').pop()  →  strip **bold**/__emphasis__  →  toLowerCase  →  strip leading numbering  →  strip trailing . : - – —
"**Paper** > **6 References**"      → "references"
"7. Bibliographie"                  → "bibliographie"
"6.1 References:"                   → "references"
"IV. References"                    → "references"
```

`SKIP_SECTION_HEADERS` (`markdown-chunking.ts:37-44`) holds the exact labels:

| Label (after normalisation) | Reason |
|---|---|
| `references` | Standard academic references section |
| `bibliography` | Alternative references section |
| `works cited` | MLA-style references section |
| `further reading` | Supplementary reading lists |
| `acknowledgements` / `acknowledgments` | Non-substantive content |
| `literature` | German/European literature list |
| `credit authorship contribution statement` | Journal boilerplate |
| `bibliographie`, `literaturverzeichnis` | German papers (`7. Bibliographie`) |

- **The comparison stays an exact set lookup — no `ilike`.** `Reference Architecture` and
  `Results` are content; `References` is back matter. A `%reference%` match would delete real
  sections (test case in `scripts/test-markdown-chunking.ts`).
- **`AWRAG_DROP_REFERENCES=false`** keeps reference/appendix sections (citation workloads:
  "which works does this paper cite"). The flag is read **per call** (`shouldDropReferenceSections()`),
  no migration, no restart needed.
- The suppression happens in `flushSection()`: the section still consumes its lines while parsing
  (so content cannot leak into the neighbouring section) but produces zero chunks.

**Note:** documents ingested before the fix still carry reference chunks. `scripts/reingest-from-markdown.ts`
replaces them per document (`--all-reference-docs`, `--dry-run` first).

#### Skipped Sections — Upload Path Coverage

The skip-section guard lives **inside** `chunkMarkdownByHeaders()` itself, not at the caller level. Since all three upload paths route through `processUpload()` → `chunkMarkdownByHeaders()`, the feature takes effect universally with no per-path changes required:

| Upload Path | Call Chain | Skips References? |
|---|---|---|
| Manual direct upload | `processUpload()` → `chunkMarkdownByHeaders()` | ✅ Yes |
| Zotero import | `processUpload()` (Phase C) → `chunkMarkdownByHeaders()` | ✅ Yes |
| ZIP / RIS / BibTeX import | `processUpload()` via `batchUploadPDFs()` → `chunkMarkdownByHeaders()` | ✅ Yes |

---

## Chunk Context Prefix (Contextual Retrieval, Task #693)

`document_chunks.context_prefix` (`text`, nullable, migration
`20261213_add_context_prefix_to_document_chunks.sql`, applied in Prod) carries a short, deterministic
context string per chunk. It is written at upload time and used only as embedding input, never as
citation text.

### Behaviour

| Aspect | Ist-Stand 22.12.2026 |
|---|---|
| Switch | `CONTEXTUAL_CHUNKS=1` in `/var/www/awrag.io/.env.production.local`. Default: **off**, then `context_prefix` is `null` and nothing else changes. Am 22.12.2026 ist die Variable **nicht gesetzt** — derzeit entstehen also keine neuen Präfixe. |
| Prefix content | File name without extension + first 300 characters of `document_summary` + section header of the chunk, joined with ` — `, whitespace collapsed, cut at 600 characters (`upload-processor.ts:272–281`, am 22.12.2026 geprüft) |
| Cost | No LLM call per chunk. The prefix is assembled from data that already exists at that point of the pipeline. |
| Stored `content` | Unchanged. Only `context_prefix` is added, so quotes and citations stay verbatim. |
| Embedding input | `scripts/embedding-worker-shared.ts:43–44` embeds `context_prefix + "\n\n" + content` when a prefix exists, `content` otherwise. |
| Lexical index | `content_tsv` also indexes the prefix (`simple || german`, see next section). The trigger fires on `content` updates, so a row inserted with prefix and content gets one combined vector. |
| Backfill | None. Measured 22.12.2026 on the self-hosted stack: **5 000 of 31 236 chunks carry a prefix, all from 96 documents created 17.12.2026** — ein Testlauf, kein Bestand. Alle übrigen Zeilen bleiben `context_prefix = null`. |

The prefix is applied **before** the embedding is computed, so a document uploaded with the switch
on is embedded with context; a document uploaded with the switch off is not. Both live in the same
index afterwards, which is intentional (no re-embedding of the corpus).

---

## Lexical Index: bilingual tsvector (Tasks #694, #695)

Retrieval is hybrid: the vector leg runs on `summary_embedding` / `embedding`, the keyword leg runs
on Postgres full-text search. Both configs are always used together.

| Object | Build | Where |
|---|---|---|
| `document_chunks.content_tsv` | Trigger `tsvector_update_trigger` → `document_chunks_content_tsv_trigger()`, `to_tsvector('simple', coalesce(context_prefix,'') \|\| ' ' \|\| coalesce(content,'')) \|\| to_tsvector('german', …)` | `20261214_content_tsv_bilingual.sql` |
| `documents.title_author_tsv` | Generated column, `simple \|\| german` over title and authors | `20261214_title_author_tsv_bilingual.sql` |
| `documents.document_summary_tsv` | Generated column, not used by the search functions | pre-existing |
| Queries | Every `tsquery` in `hybrid_search` and `hybrid_document_search` is `websearch_to_tsquery(...) \|\| websearch_to_tsquery(...)` (fallback `plainto_tsquery`, same pattern) | `20261214_search_functions_bilingual.sql` |

Rule: index side and query side change together. A function that queries only `'simple'` against an
index that mixes both configs (or the reverse) silently stops matching.

**Measured limit (16.12.2026):** Snowball-German unifies inflection only. It does not unify
derivation (`Revision` vs `Revisionierung`) and does not split compounds (`Kreiselpumpe` stays
`kreiselpump`). On the current corpus the stemming gain is **0**: 207 chunks contain the string
"pump", and both `to_tsquery('simple','pump')` and `to_tsquery('german','pump')` match exactly 131
of them.

---

## Embedding Workers und Routing: `GPU_ENABLED` (seit 24.12.2026)

Die Embedding-Jobs laufen asynchron aus der Tabelle `embedding_jobs`. `scripts/embedding-worker-cpu.ts`
liest den Rueckstand (`getQueueSnapshot`) und schreibt `target='auto'`-Jobs auf die Kapazitaet, die
sie abarbeiten soll (`chooseTarget`, `scripts/routing.ts`). Der GPU-Worker holt ausschliesslich
`target='gpu'`, der CPU-Worker ausschliesslich `target='cpu'` — ein Job auf einer nicht existierenden
Kapazitaet wird von niemandem abgeholt.

| Schalter / Zustand | Routing | Wer holt ab |
|---|---|---|
| `GPU_ENABLED` false (**Default**, auch wenn die Variable fehlt) | immer `cpu`, unabhaengig vom Rueckstand | CPU-Worker |
| `GPU_ENABLED` true, `totalPendingChunks < 1000` | `cpu` | CPU-Worker |
| `GPU_ENABLED` true, `totalPendingChunks ≥ 1000`, `gpu_server_state.status = 'running'` | `gpu` | GPU-Worker (auf dem GPU-Server) |
| `GPU_ENABLED` true, aber Server nicht `running` | `cpu` (Rueckfall, `d82eea4`) | CPU-Worker |

`GPU_ENABLED` ist kein Performance-Knopf, sondern ein Kapazitaets-Schalter: er sagt, ob es ueberhaupt
eine GPU gibt. Gelesen wird er an drei Stellen:

1. **Routing** (`chooseTarget`): bei false immer `'cpu'`, der Rueckstand ist dann egal. Damit
   entfaellt der Dauer-Churn, bei dem `auto`-Jobs bei Last auf `gpu` geschrieben und vom Reclaim wieder
   zurueckgeholt wurden.
2. **`scripts/gpu-controller.ts`**: der Prozess loggt beim Start `GPU disabled, exiting
   (GPU_ENABLED=false)` und beendet sich **vor** dem ersten UpCloud-Aufruf (zusaetzlich eine Sperre in
   `startSequence`). Der Controller ist der einzige Ort, der einen kostenpflichtigen GPU-Server startet
   oder stoppt; ohne Schalter kann er das nicht. Der Code bleibt vollstaendig erhalten — es gibt nur
   keinen Aufruf.
3. **`scripts/ragbox-health.sh`**: bei false erscheinen keine `❌ GPU Worker: Down` /
   `❌ GPU Controller: Down`-Zeilen und keine GPU-Health-Abfrage, sondern eine Zeile
   `⏸  GPU: disabled (GPU_ENABLED=false)`. Der Wert wird aus der Umgebung oder aus
   `/var/www/awrag.io/.env.production.local` gelesen.

Beim Start holt der CPU-Worker einmalig alle liegengebliebenen `target='gpu'`-Jobs zurueck
(`reclaimGpuJobs`, idempotent: nur `status='pending'`), zusaetzlich bei jedem Poll, solange
`gpuAvailable` false ist. Bestehende Jobs aus der Zeit vor dem Deploy werden damit abgearbeitet; neue
koennen nicht mehr dorthin gelangen. `EMBEDDING_SERVICE_URL_GPU` bleibt unangetastet, weil sie erst
gebraucht wird, wenn der Schalter wieder auf true geht.

Um eine GPU anzumelden: `GPU_ENABLED=true` in die Runtime-Env setzen, Controller-Unit aktivieren,
GPU-Worker-Unit auf dem GPU-Server starten. Ohne diese drei Dinge bleibt das System auf CPU, und das
ist der beabsichtigte Zustand. Unit-Test der Logik: `npm run test:gpu-flag`.

---

## Embedding-Worker: Batches, nginx-Grenzen und Statuswerte (Stand 24.12.2026)

`scripts/embedding-worker-shared.ts` holt die Chunk-Texte und schreibt die Vektoren zurück. Beide
Richtungen laufen über nginx vor `api.awrag.io`, und beide waren an derselben Stelle zu groß:

| Richtung | Batch | Grenze davor | Begründung im Code |
|---|---|---|---|
| **Lesen** (`fetchChunkTexts`, `id=in.(...)`) | **40** IDs | nginx antwortet ab **90–100 IDs** mit `502 Bad Gateway` (`upstream sent too big header`, Default `proxy_buffer_size 4k`), nicht mit 414 | gemessen gegen `/rest/v1/document_chunks`: 20 IDs = 907 B → 200, 90 = 3 497 B → 200, 100 = 3 867 B → 502; 40 IDs = 1,6 KiB |
| **Schreiben** (`bulk_update_chunk_embeddings`) | **25** Chunks | `client_max_body_size 1m` (nur `/storage/v1/` hat 50m) → **HTML 413**; ein Vektor wiegt im JSON ~16,5 KiB, harte Grenze 62 Chunks | 25 Chunks ≈ 410 KiB ≈ 40 % des Limits, 2,5× Luft |
| Embedding-Requests an den Sidecar | **64** Texte je Request | Service-Grenze, 120 s Timeout je Batch | `BATCH_SIZE` in `generateEmbeddingsBatched()` |

Beide Grenzen sind im Code gesetzt (nicht per nginx-Tuning). Vor dem Fix verbrannte jeder Job mit
mehr IDs drei Versuche und ließ das Dokument auf `processing` mit `embedding is null` stehen —
sichtbar in keiner Suche, obwohl die Chunks existierten. Ein 321-Chunk-Job läuft mit den neuen
Werten in ~57 s durch (9 Lese-Batches à 40, 13 Schreib-Batches à 25).

Retry: `markJobFailed()` setzt `embedding_jobs.status = 'failed'`, zählt `attempts` hoch und plant
`next_retry_at` mit 5 s / 25 s / 125 s; nach **3** Versuchen bleibt der Job dauerhaft `failed`.

### Statuswerte: `processing` / `completed` / `failed`

| Wert | Wer setzt ihn | Bedeutung |
|---|---|---|
| `processing` | `upload/start`, `POST /api/v1/documents`, `POST /api/v1/documents/file`, `reingest-from-markdown.ts` | Zeile und Blob existieren, Chunks und/oder Vektoren fehlen noch. Die Antwort `202` bedeutet genau das. |
| `completed` | Embedding-Worker (`embedding-worker-shared.ts`) | **erst wenn** die Chunk-Jobs durch sind **und** `documents.summary_embedding` gesetzt ist. Vorher ist das Dokument nicht auffindbar. |
| `failed` | `embedding-worker-shared.ts` (Job-Ebene), `import-progress.ts`, `zip-import-processor.ts` | Fehler. Auf Dokumentebene selten: ein Fehler **im** `processUpload()` (Extraktion, Summary, Chunking) rollt zurück und **löscht** die Zeile — `GET /api/v1/documents/{id}` antwortet dann `404`, es bleibt kein `failed`-Dokument zum Nachsehen. Ein `failed`-Dokument entsteht, wenn die Chunks stehen und die Embedding-Jobs ihre drei Versuche verbrauchen: `status` bleibt `processing`, `has_embedding` bleibt `false`, das Dokument ist unsichtbar. |

Daraus folgt für jede Abnahme: `status: completed` **und** `has_embedding: true` prüfen, nicht nur
`status`. Und: `processing` bei 0 Chunks ist ein Pipeline-Abbruch, `processing` bei >0 Chunks ohne
`embedding` ist ein Worker-Abbruch — zwei verschiedene Ursachen, gleiche Anzeige.

---

## Markdown Display Pipeline

The project library UI (`/app/library`) displays stored markdown content in the document detail panel. This closes the loop from upload → storage → user-facing display.

### Architecture

```
Document selected in Project Library
  → API fetch includes markdown_path (projects/[id]/documents route)
  → User clicks "Markdown" tab in DocumentDetailPermanentPanel
  → Lazy download from ragbox-docs bucket via supabase.storage.download(markdown_path)
  → Render markdown content in <pre> element
```

### Implementation Details

**1. API Layer — `src/app/api/projects/[id]/documents/route.ts:41`**

The SELECT string includes `markdown_path`:

```sql
id, filename, original_name, file_size, status, created_at, storage_path, metadata, document_summary, markdown_path
```

This returns `markdown_path` for every document in the API response, regardless of file type.

**2. Frontend Types — `src/components/projects/DocumentDetailPermanentPanel.tsx:66`**

The local `Document` interface includes:

```typescript
markdown_path?: string | null;
```

**3. Tab UI — `DocumentDetailPermanentPanel.tsx:223-244`**

Two-button pill toggle at the top of the detail panel:

- **Metadata** tab — shows summary, structured metadata, tags, upload date (existing view, unchanged)
- **Markdown** tab — shows the markdown content fetched on-demand from Storage

**4. Lazy Fetch — `DocumentDetailPermanentPanel.tsx:137-150`**

```typescript
React.useEffect(() => {
  if (activeTab !== 'markdown' || !document?.markdown_path) return;
  setMarkdownLoading(true);
  supabase.storage
    .from('ragbox-docs')
    .download(document.markdown_path)
    .then(({ data, error }) => {
      if (error || !data) { setMarkdownLoading(false); return; }
      data.text().then(text => {
        setMarkdownContent(text);
        setMarkdownLoading(false);
      });
    });
}, [activeTab, document?.markdown_path]);
```

Key behaviors:

- **Fetch is lazy**: storage download only fires when user clicks "Markdown" tab AND `markdown_path` is non-null
- **No re-fetch**: `markdownContent` persists in state for the lifetime of the selected document; switching tabs back and forth does not re-download
- **Graceful fallback**: documents without `markdown_path` show "No markdown available for this document."

**5. Render — `DocumentDetailPermanentPanel.tsx:339-370`**

The Markdown tab renders the document header (title, file size badge, status badge) followed by the markdown content in a `<pre>` element with monospace font. Three states:

- No `markdown_path` → "No markdown available for this document."
- Loading → "Loading…"
- Loaded → `<pre>` with raw markdown text

### Display by File Type

| File Type | What user sees in Markdown tab | Quality |
|---|---|---|
| **PDF** | Layout-aware markdown from pymupdf4llm | High — headers, tables, lists preserved |
| **DOCX (Pandoc)** | Rich markdown from Pandoc | High — headings, lists, emphasis, tables |
| **DOCX (mammoth fallback)** | Unstructured plain text | Low — no markup, just raw text |
| **MD** | Original file content | Exact — what they uploaded |
| **TXT** | Raw plain text | Low — no structure |
| **XLSX/XLS/CSV** | Markdown tables with sheet headers | Good — tabular data is readable; XLSX/XLS now chunked by sheet headers |

---

## Import Pipelines

In addition to direct (manual) file upload, awRAG supports two import pipelines that ingest academic PDFs from external sources. Both delegate document processing to `processUpload()` in `upload-processor.ts`, then apply source-specific metadata enrichment on top — mirroring the same overwrite pattern.

---

### ZIP / BibTeX / RIS Import Pipeline

A two-phase architecture that accepts a `.zip` archive containing PDFs alongside `.ris` and/or `.bib` citation files. The ZIP is typically exported from a reference manager like Mendeley, Zotero, or EndNote.

#### End-to-End Flow

```
User drops .zip → Client uploads to Supabase Storage → API creates import_job →
Fire-and-forget background processing:
  Phase 1: Extract PDFs → For each PDF: duplicate check, upload to storage, create doc record, call processUpload()
  Phase 2: Parse .ris/.bib files → Match citation entries to documents by title → Overwrite metadata with citation-ground-truth
ZIP cleanup after processing (deleted from storage)
```

#### Phase 1: Batch PDF Ingestion (`zip-import-processor.ts`)

| Step | What happens | File:Line |
|---|---|---|
| ZIP download | Download ZIP from `ragbox-docs` Storage | `zip-import-processor.ts:207-224` |
| PDF extraction | Filter ZIP entries for `.pdf` only (max 100, excludes `__MACOSX`/resource forks) | `zip-import-processor.ts:244-255` |
| Quota enforcement | Check document count against subscription plan limits | `zip-import-processor.ts:324-355` |
| Per-PDF processing | For each PDF: duplicate check → upload to Storage → create `documents` record (`status: 'processing'`, `metadata: null`) → call `processUpload()` | `zip-import-processor.ts:55-149` |
| Progress tracking | Update `import_jobs.processed_files` after each PDF | `zip-import-processor.ts:142-145` |

**Key design:** `zip-import-processor.ts` does NOT perform extraction/chunking/embedding itself. It delegates entirely to `processUpload()` (imported at line 14). This means any improvements to `upload-processor.ts` (new extractors, better chunking, markdown persistence, etc.) automatically flow through to ZIP imports.

**The full `processUpload()` pipeline runs for each PDF:**

```
processUpload() → extractTextFromPDFOnly() (pymupdf4llm sidecar)
               → persist .md artifact to Storage + set markdown_path
               → summarizeDocument() (src/lib/rag/document-summary.ts) — summary + metadata with source: 'summary_extraction'
               → chunkMarkdownByHeaders() or chunkTextByTokens()
               → store chunks (embedding: null)
               → enqueue embedding jobs (fire-and-forget, workers update status)
```

#### Phase 2: Metadata Enrichment (`metadata-enrichment.ts`)

After all PDFs are ingested, Phase 2 overwrites LLM-extracted metadata with **citation-ground-truth** from RIS/BibTeX files. This is the key differentiator of the ZIP import pipeline.

**Why overwrite?** Citation metadata from RIS/BibTeX is ground truth from the reference manager — more reliable and structured than what the LLM infers from document text. A paper's authors, DOI, journal, volume/issue/pages come directly from the reference database.

| Step | What happens | File:Line |
|---|---|---|
| Parse citation files | Re-open ZIP via `AdmZip`, filter for `.ris` and `.bib` files, dispatch to `parseRISFile()` or `parseBibTeXFile()` | `metadata-enrichment.ts:178-257` |
| Build metadata map | Creates `Map<string, {metadata, source}>` with dual-key indexing (see Matching Strategy below) | `metadata-enrichment.ts:217-243` |
| Find documents to enrich | Query `documents` where `metadata IS NULL OR metadata->>source = 'summary_extraction'` | `metadata-enrichment.ts:84` |
| Match citations to documents | For each citation entry, call `findDocumentByTitle()` — matches on `metadata.normalized.title` or falls back to extracting title from `document_summary` text pattern | `metadata-enrichment.ts:101-123` |
| Overwrite metadata | On match, build `MetadataEnvelope` with `source: 'ris'` or `source: 'bibtex'` and update `documents.metadata` JSONB column | `metadata-enrichment.ts:269-313` |
| Graceful degradation | If Phase 2 fails entirely, job still succeeds — documents keep their summary-extraction metadata | `metadata-enrichment.ts:417-421` |

#### Citation Parsers (`citation-parser.ts`)

**RIS Parser** (`citation-parser.ts:100-304`) — Parses tag-value pairs (`TY  - Type`, `TI  - Title`, etc.) split by `ER` (End of Reference) markers.

| RIS Tag | Field | Notes |
|---|---|---|
| TI / T1 | title | Primary match key |
| AU / A1 / A2 | authors | Multiple entries → array |
| PY / Y1 | year | Regex extracts 4-digit year |
| DO | doi | Direct mapping |
| JO / JF / T2 | journal | First non-empty wins |
| KW | tags/keywords | Multiple entries → array |
| L1 / L2 / UR | fileReference | Extracts filename from path/URL |
| **M3** | **fileUuid** | **Mendeley-specific**: UUID pattern for primary matching |
| AB / N2 | abstract | First non-empty wins |
| TY | itemType | Reference type |
| PB | publisher | |
| VL / IS / SP / EP | volume, issue, startPage, endPage | Combined into `pages` |

**BibTeX Parser** (`citation-parser.ts:323-515`) — Uses regex to find `@type{key, ...}` entries and extract fields.

| Field | Mapping | Notes |
|---|---|---|
| title | title | LaTeX cleaned |
| author | authors | Split by " and " |
| year | year | 4-digit extraction |
| doi | doi | |
| journal / journaltitle / booktitle | journal | First non-empty |
| keywords | tags | Split by comma/semicolon |
| file | fileReference | Filename extracted from path `:path/to/file.pdf:PDF` |
| abstract | abstract | |

**Notable:** BibTeX parser does NOT have `fileUuid` matching (unlike RIS with M3). BibTeX imports rely entirely on filename/title matching.

#### Matching Strategy — How Citations Are Linked to Documents

The citation parser builds a map with **dual-key indexing**, but actual enrichment uses **title-only matching**:

1. **Primary key** (in map): UUID from `fileUuid` (Mendeley M3 field) → `normalizeFilename(uuid)`
2. **Fallback key** (in map): `fileReference` from citation (e.g. `Smith_2020.pdf`) → `normalizeFilename(filename)`
3. **Tertiary key** (in map): `normalizeFilename(title)` when no fileReference exists

**However**, `enrichDocumentsWithMetadata()` iterates over map **values** and matches by title against documents — the filename/UUID keys are parsed but not used for the actual lookup. This means:

- Matching works regardless of file type
- Matching can be fragile if titles differ between citation record and LLM-extracted metadata
- The `normalizeFilename()` function (`citation-parser.ts:28-35`) normalizes for comparison: lowercase → remove extension → remove special chars/spaces/underscores/parens → keep hyphens → alphanumeric + hyphens

#### Metadata Envelope Format

```typescript
// From types/metadata.ts:156-165
interface MetadataEnvelope {
  source: 'zotero' | 'ris' | 'bibtex' | null;
  raw: Record<string, any>;        // Preserved original fields
  normalized: NormalizedMetadata;   // Cleaned, standardized
}
```

Stored in `documents.metadata` JSONB column. The `source` field indicates provenance:
- `'summary_extraction'` — set by Phase 1 (LLM-inferred from document text)
- `'ris'` — set by Phase 2 (ground truth from RIS file)
- `'bibtex'` — set by Phase 2 (ground truth from BibTeX file)

Phase 2 intentionally overwrites `summary_extraction` metadata with citation metadata when a match is found.

#### ZIP Import Architecture Summary

```
zip-import-processor.ts ──────────────────────────────────────────────────
│                                                                         │
│  Phase 1: batchUploadPDFs()                                             │
│    ├─ Duplicate check (original_name + file_size + user_id)             │
│    ├─ Upload PDF to ragbox-docs Storage                                 │
│    ├─ Create document record (metadata: null, status: 'processing')     │
│    └─ processUpload() ←──── same pipeline as manual upload              │
│         ├─ extractTextFromPDFOnly() (pymupdf4llm sidecar)               │
│         ├─ Persist .md artifact + set markdown_path                     │
│         ├─ summarizeDocument() (src/lib/rag/document-summary.ts)        │
│         ├─ chunkMarkdownByHeaders() / chunkTextByTokens()               │
│         ├─ Store chunks (embedding: null)                               │
│         └─ Enqueue embedding jobs (fire-and-forget)                     │
│                                                                         │
│  Phase 2: enrichDocumentsWithMetadata() ─── UNIQUE TO ZIP IMPORT        │
│    ├─ Parse .ris / .bib from ZIP                                        │
│    ├─ Build citation metadata map (dual-key: fileUuid / fileReference)  │
│    ├─ Match citations to documents by title                             │
│    └─ Overwrite metadata → {source: 'ris' | 'bibtex'}                  │
│                                                                         │
│  Cleanup: Delete ZIP from Storage                                       │
└─────────────────────────────────────────────────────────────────────────┘
```

#### Key Differences from Manual (Direct) Upload

| Aspect | Manual Upload | ZIP Import |
|---|---|---|
| Document processing | `processUpload()` directly | `processUpload()` via `batchUploadPDFs()` |
| Metadata source | LLM summary extraction only (`source: 'summary_extraction'`) | LLM summary then citation overwrite (`source: 'ris'` or `'bibtex'`) |
| When metadata is set | During `processUpload()` (single pass) | After all PDFs uploaded (Phase 2) |
| Progress tracking | `documents.status` column | `import_jobs` table (DB-backed) |
| File cleanup | Original file kept in Storage | ZIP deleted from Storage after processing |
| Error model | Full rollback on any failure | Per-PDF graceful degradation; Phase 2 failure doesn't fail job |

---

### Zotero Import Pipeline

Imports documents directly from a user's Zotero library via the Zotero API. Uses `processUpload()` (same pipeline as manual and ZIP uploads) with a Zotero metadata overlay applied afterward.

#### End-to-End Flow

```
User enters Zotero credentials → Preview library (collections) → Select collections → Start Import →
Background processing per item:
  Fetch PDF attachments → Download PDF from Zotero → Extract Zotero metadata envelope →
  Upload PDF to Storage → Create document record (status: 'processing', metadata: null, zotero_key) →
  processUpload() → extraction, markdown persistence, summary, chunking, embedding enqueue →
  Zotero metadata overlay (overwrite summary_extraction with source: 'zotero') →
  Workers complete embeddings async → status auto-updates to 'completed'
```

#### Key Files

| File | Role |
|---|---|
| `src/app/app/import/zotero/page.tsx` | UI: credentials form, library preview, import trigger |
| `src/app/api/import/zotero/preview/route.ts` | API: library preview (collection list + stats) |
| `src/app/api/import/zotero/start/route.ts` | Core orchestrator: auth, quota, import execution, per-item processing |
| `src/app/api/import/zotero/status/[importId]/route.ts` | API: progress polling (in-memory state) |
| `src/lib/utils/zotero-client.ts` | Zotero API wrapper: collections, items, attachments, download, metadata |

#### Phase A: Preview

1. User enters Zotero User ID + API Key on `/app/import/zotero`
2. Frontend calls `GET /api/import/zotero/preview?userId=...&apiKey=...`
3. Returns collection list with per-collection `itemCount`, `totalItems`, `estimatedCost`

#### Phase B: Import Execution (`start/route.ts`)

For each selected collection:

1. Ensures a project exists — creates one named after the Zotero collection
2. Paginates items in the collection (batch size 50) via `fetchZoteroItems()`
3. For each item, calls `processZoteroItem()`

Inside `processZoteroItem()` — Four-Phase Architecture:

| Phase | What happens | Details |
|---|---|---|
| **A: Download + Metadata** | Download PDF from Zotero, extract Zotero metadata envelope | `downloadZoteroPDF()` + `extractZoteroMetadata()` → `MetadataEnvelope` with `source: 'zotero'` |
| **B: Storage + Document** | Upload PDF to Storage, create document record | Document created with `status: 'processing'`, `metadata: null`, `zotero_key` set (matches ZIP import pattern) |
| **C: Process** | Call `processUpload()` | Handles extraction, markdown persistence, summary, chunking, embedding enqueue (fire-and-forget). Workers update status. |
| **D: Metadata Overlay** | Overwrite metadata with Zotero envelope | Single UPDATE: `metadata = zoteroEnvelope`. Non-blocking — on failure, doc keeps `summary_extraction` metadata from `processUpload()` as fallback. |

**The full `processUpload()` pipeline runs for each PDF (same as ZIP import):**

```
processUpload() → extractTextFromPDFOnly() (pymupdf4llm sidecar)
               → persist .md artifact to Storage + set markdown_path
               → summarizeDocument() (src/lib/rag/document-summary.ts) — summary + metadata with source: 'summary_extraction'
               → chunkMarkdownByHeaders() or chunkTextByTokens()
               → store chunks (embedding: null)
               → enqueue embedding jobs (fire-and-forget, workers update status)
```

**Then Phase D overlays Zotero metadata on top:**

```
UPDATE documents SET metadata = {source: 'zotero', raw: {...}, normalized: {...}} WHERE id = documentId
```

This is the same overwrite pattern as ZIP Phase 2, where citation-ground-truth replaces LLM-inferred metadata.

#### Zotero Import Architecture Summary

```
zotero/start/route.ts ──────────────────────────────────────────────────────
│                                                                           │
│  Phase A: Download + Metadata                                            │
│    ├─ fetchZoteroItemAttachments() → filter for PDFs                     │
│    ├─ downloadZoteroPDF() → pdfBuffer                                    │
│    └─ extractZoteroMetadata() → MetadataEnvelope {source: 'zotero'}     │
│                                                                           │
│  Phase B: Storage + Document                                             │
│    ├─ Upload PDF to ragbox-docs Storage                                  │
│    └─ Create document record (status: 'processing', metadata: null)     │
│                                                                           │
│  Phase C: processUpload() ←──── same pipeline as manual + ZIP upload     │
│    ├─ extractTextFromPDFOnly() (pymupdf4llm sidecar)                     │
│    ├─ Persist .md artifact + set markdown_path                           │
│    ├─ summarizeDocument() (src/lib/rag/document-summary.ts)              │
│    ├─ chunkMarkdownByHeaders() / chunkTextByTokens()                     │
│    ├─ Store chunks (embedding: null)                                     │
│    └─ Enqueue embedding jobs (fire-and-forget)                           │
│                                                                           │
│  Phase D: Zotero Metadata Overlay ──── UNIQUE TO ZOTERO IMPORT           │
│    └─ Overwrite metadata → {source: 'zotero', raw, normalized}           │
│                                                                           │
│  Rollback on failure: delete chunks → delete .md + PDF from storage →    │
│                       delete document record                              │
└───────────────────────────────────────────────────────────────────────────┘
```

#### Key Differences from Manual Upload and ZIP Import

| Aspect | Manual Upload | ZIP Import | Zotero Import |
|---|---|---|---|
| Processing function | `processUpload()` | `processUpload()` via `batchUploadPDFs()` | `processUpload()` + Zotero metadata overlay |
| Metadata source | LLM summary extraction | LLM summary → citation overwrite | LLM summary → Zotero API overwrite |
| Metadata format | `{source: 'summary_extraction'}` | `{source: 'ris' or 'bibtex'}` | `{source: 'zotero', raw: {...}, normalized: {...}}` |
| Markdown persistence | ✅ `.md` artifact + `markdown_path` | ✅ via `processUpload()` | ✅ via `processUpload()` |
| Duplicate extraction | Single pass | Single pass per PDF | Single pass |
| Embedding strategy | Fire-and-forget (workers complete async) | Fire-and-forget (workers complete async) | Fire-and-forget (workers complete async) |
| Document status | Worker auto-updates to `'completed'` | Worker auto-updates to `'completed'` | Worker auto-updates to `'completed'` |
| File types supported | PDF, DOCX, MD, TXT, XLSX/XLS/CSV | PDF only | PDF only |
| Progress tracking | `documents.status` | `import_jobs` table (DB-backed) | In-memory `Map<string, ImportState>` |
| Storage path | `{userId}/{projectId}/{uuid}.{ext}` | `{userId}/{projectSlug}/{uuid}.pdf` | `{userId}/{collectionSlug}/{uuid}.pdf` |
| When metadata is set | During `processUpload()` | After all PDFs uploaded (Phase 2) | After `processUpload()` completes (Phase D) |
| Metadata overwrite fails | N/A | Job still succeeds (graceful degradation) | Document keeps `summary_extraction` metadata (graceful degradation) |

#### Zotero Metadata Envelope

Zotero provides the richest metadata of any import source, as it comes directly from the Zotero API rather than being inferred by an LLM or parsed from a citation file:

```typescript
{
  source: 'zotero',
  raw: {
    key: 'ABC12345',
    itemType: 'journalArticle',
    title: '...',
    creators: [{firstName: '...', lastName: '...', creatorType: 'author'}],
    DOI: '10.1234/...',
    publicationTitle: '...',
    volume: '10',
    issue: '3',
    pages: '123-145',
    date: '2024',
    tags: [{tag: '...'}],
    // ... all Zotero fields preserved
  },
  normalized: {
    title: '...',
    authors: ['...'],
    year: 2024,
    journal: '...',
    doi: '10.1234/...',
    tags: ['...'],
    volume: '10',
    issue: '3',
    pages: '123-145',
    // ... cleaned, standardized
  }
}
```

#### Remaining Known Issues

1. **In-memory progress tracking** — `import-progress.ts` uses a `Map<string, ImportState>`. All state is lost on server restart or redeployment. `types/import.ts` already defines `ImportJob` types suggesting a DB-backed migration was planned.
2. **PDF-only limitation** — The attachment filter at `zotero-client.ts:210-215` hard-codes `contentType === 'application/pdf'`. Zotero libraries commonly contain EPUB, DOCX, and HTML snapshots.

---

## End-to-End Flows by File Type

### PDF

```
PDF → pymupdf4llm sidecar (layout-aware, use_layout=True)
     → ftfy + normalize_arabic_text() (NFKC for Arabic/Hebrew presentation forms → standard Unicode) + clean_extracted_markdown() cleanup
     → if mostly image placeholders: fallback to fitz.Page.get_text(sort=True) via extract_text_with_fitz()
     → persist .md artifact to ragbox-docs Storage
    → set markdown_path on documents table
    → chunkMarkdownByHeaders() (if headers) or chunkTextByTokens() (fallback)
    → summary + metadata extraction
    → store chunks → enqueue embedding jobs → async workers complete
    → viewable in Markdown tab
```

### DOCX

```
DOCX → extractMarkdownFromWordWithPandoc() (Pandoc)
    → on failure: extractTextFromDOCXOnly() (mammoth fallback)
    → persist .md artifact to ragbox-docs Storage
    → set markdown_path on documents table
    → chunkMarkdownByHeaders() (if headers) or chunkTextByTokens() (fallback)
    → summary + metadata extraction
    → store chunks → enqueue embedding jobs → async workers complete
    → viewable in Markdown tab
```

### MD

```
MD → extractTextFromTextOnly() (raw UTF-8)
   → set markdown_path = storagePath (original file IS the markdown)
   → chunkMarkdownByHeaders() (if headers) or chunkTextByTokens() (fallback)
   → summary + metadata extraction
   → store chunks → enqueue embedding jobs → async workers complete
   → viewable in Markdown tab
```

### XLSX / XLS / CSV

```
XLSX/XLS/CSV → extractTextFromExcelOnly()
    → produces markdown tables with ## Sheet: <name> headers (XLSX/XLS) or plain CSV table (CSV)
    → persist .md artifact to ragbox-docs Storage
    → set markdown_path on documents table
    → chunkMarkdownByHeaders() (if ## headers detected — always for XLSX/XLS) or chunkTextByTokens() (fallback — CSV has no ## headers)
    → summary + metadata extraction
    → store chunks → enqueue embedding jobs → async workers complete
    → viewable in Markdown tab
```

### TXT

```
TXT → extractTextFromTextOnly()
    → persist .md artifact to ragbox-docs Storage
    → set markdown_path on documents table
    → chunkTextByTokens() (always token-based)
    → summary + metadata extraction
    → store chunks → enqueue embedding jobs → async workers complete
    → viewable in Markdown tab
```

---

## Pandoc vs MarkItDown — Historical Decision Context

This comparison table was produced during the evaluation phase (before Task #513). Pandoc was selected for its superior DOCX→Markdown fidelity.

| Dimension | Pandoc (DOCX → MD) | MarkItDown (DOCX → MD) |
|---|---|---|
| Primary role | Universal document converter with strong DOCX/Markdown path | Universal "everything → Markdown" wrapper (PDF, DOCX, XLSX, PPTX, HTML, etc.) |
| DOCX → Markdown fidelity | High: preserves headings, lists, emphasis; widely used for DOCX→MD workflows | Good but secondary focus; breadth-first design, not tuned specifically for DOCX depth |
| Structural semantics | Strong: heading levels, numbered lists, basic styles mapped cleanly to Markdown | Reasonable; may flatten or simplify some structure compared to Pandoc |
| Configuration control | Rich CLI flags and extensions; fine-grained control over output | Simpler, higher-level API; fewer knobs, more "one command does it all" |
| Performance | CPU-only, fast enough for batch DOCX conversion | Also CPU-friendly; performance similar, but overhead grows with multi-format support |
| Operational model | External binary; call via subprocess or wrapper from your Python sidecar | Pure Python library/API that you embed directly in the sidecar |
| Stack fit for awRAG | Best when you prioritize maximal DOCX markdown quality over minimal dependencies | Best when you prioritize single tool for Word/Excel/PowerPoint/PDF ingestion |
| PDF handling | Available but not layout-aware enough vs PyMuPDF4LLM (you already use PyMuPDF) | Delegates to other PDF engines; not a layout specialist, weaker for complex PDFs |
| Ecosystem & maturity | Very mature, long-standing standard; many docs and examples for DOCX→MD | Newer, fast-growing; popular in LLM/agent pipelines but less battle-tested for DOCX |
| Ideal awRAG use case | High-fidelity DOCX→Markdown sidecar, feeding the markdown-aware chunker | Unified "office files → Markdown" sidecar if you want one ingestion tool for many formats |

---

## Rollback Behavior

On any failure during the pipeline (Stages 1–6), a complete rollback is performed:

1. **Fetch document** → get `storage_path`
2. **Delete chunks** → `DELETE FROM document_chunks WHERE document_id = ?`
3. **Delete storage file(s)** → `supabase.storage.from('ragbox-docs').remove([storagePath])` (also removes companion `.md` artifacts — Task #510)
4. **Delete document record** → `DELETE FROM documents WHERE id = ?`

Rollback exists in two places:
- **Stage 5 catch** (`upload-processor.ts:450–522`), specific to chunk storage and embedding enqueue failure
- **Outer catch** (`upload-processor.ts:527–588`), catches any earlier failure (extraction, summary, chunking)

Both use the service role client for the storage delete, so a rollback does not depend on the user session.

---

## Programmatic ingest (`POST /api/v1/documents`)

Agents deliver Markdown through the same pipeline as an upload. There is no second
ingestion code path: the write route creates the row and the storage object, then hands
both to `processUpload()`.

1. `POST /api/v1/documents` with `Authorization: Bearer rbx_…` (scope `documents:write`)
   and a JSON body: `title`, `content_md`, **exactly one** of `project_id` or
   `project_name` (find-or-create by exact name), optional `source_url` and `external_id`.
2. The route resolves the project, inserts the `documents` row (`status: processing`,
   `origin: agent`, `via_api_key_id`) and stores the Markdown in the `ragbox-docs` bucket.
3. `processUpload()` runs in the background with a service-role client: summary,
   header-aware chunking, chunk rows with `embedding = null`, embedding jobs.
4. The call answers `202` with `{ id, project_id, status: "processing" }` and a
   `Location: /api/v1/documents/{id}` header. `GET` on that URL reports `status`,
   `chunk_count`, `has_embedding` and the summary.

**Idempotency.** An optional `Idempotency-Key` header (8–255 characters) is stored per
`(api_key_id, key, route)`. A replay with the same key answers `200` with the original
`document_id` and `idempotent: true` and writes nothing. API keys only: an OAuth token
carries no key id, so the header is ignored there. The MCP tool `add_markdown` passes
`external_id` as the key, or a SHA-256 of the payload when none is given.

**Limit.** Vectors arrive asynchronously from the DB queue. `202` means "accepted", not
"searchable": until the embedding workers have finished, a search over the corpus will not
return the new document. `has_embedding` on the status resource is the honest check.

### File upload (`POST /api/v1/documents/file`)

Agents can deliver a file instead of Markdown. The endpoint takes
`multipart/form-data` with the file in the field `file` and **exactly one** of
`project_id` or `project_name` (find-or-create by exact name); optional `title`,
`source_url` and `external_id`. Allowed extensions: `pdf`, `docx`, `doc`, `txt`,
`md`, `markdown`, `xlsx`, `xls`, `csv`.

An optional `Idempotency-Key` header (8–255 characters) uses its own key space
(per route), so the same key works on both ingest endpoints; a replay answers
`200` with the original `document_id` and writes nothing.

The limit is `50 MB`, overridable with `MAX_AGENT_UPLOAD_MB`: a larger file is
rejected with `413`, an unsupported extension with `415`, an empty file with
`400`. An accepted upload answers `202` with `Location: /api/v1/documents/{id}`;
`GET` on that URL reports status, chunk count, `has_embedding` and the summary,
exactly as for Markdown.

The file name is sanitized for the storage path and the `markdown` extension is
normalized to `md`, because the pipeline only treats `md` as text. The stored
`original_name` keeps the uploaded name unchanged.

**Verhältnis zum MCP-Tool `add_file`.** `add_file` ist nur eine Hülle um genau diese Route: es
nimmt die Bytes als Base64, prüft **4 MB dekodiert** und baut serverseitig ein `FormData`, das es
hier ablegt. Es gibt keine zweite Ingest-Logik. Wer mehr als 4 MB schicken will, ruft diese Route
direkt mit `multipart/form-data` auf (bis 50 MB). Details:
[`mcp-agent-connector.md`](https://awrag.io/connect) §3.3.

---

## Architecture: File Roles & Responsibilities

### `upload-processor.ts` — Pipeline Orchestrator

The single entry point for the entire upload pipeline. It does **not** perform any extraction itself. Instead, it coordinates all stages:

1. Calls extractor primitives (from `pdf-processing.ts`, `pandoc-extraction.ts`)
2. Persists markdown to Supabase Storage and sets `markdown_path`
3. Generates document summary via the summary module (`src/lib/rag/document-summary.ts`)
4. Chooses chunking strategy (markdown-header-aware vs token-based)
5. Stores chunks and enqueues embedding jobs
6. Handles full rollback on failure

### `pdf-processing.ts` — Extraction Primitives Library

Despite its name, this file contains extractors for **all** file types, not just PDF:

- `extractTextFromPDFOnly()` — PDF via pymupdf4llm sidecar (with local fallback)
- `extractTextFromDOCXOnly()` — DOCX via mammoth (plain text, low quality)
- `extractTextFromTextOnly()` — TXT/MD raw UTF-8 read
- `extractTextFromExcelOnly()` — XLSX/XLS/CSV → markdown tables with `## SheetName` headers

It also contains **legacy combined functions** (`processPDFToChunks()`, `processExcelToChunks()`, `processDOCXToChunks()`) that do extraction + chunking + embedding as monoliths. These pre-date `upload-processor.ts` and remain for potential external consumers, but are no longer used by any import pipeline (Zotero migrated to `processUpload()` in Task #518).

**Why is Excel in `pdf-processing.ts`?** Historical accretion. The file started as PDF-only, then DOCX, TXT, and Excel extractors were added without renaming. It is effectively a "document extraction utilities" file named after its original sole purpose.

### `pandoc-extraction.ts` — Isolated DOCX→Markdown Primitive

Clean, standalone utility extracted in Task #513. Converts DOCX/DOC to high-quality markdown via the Pandoc CLI. Called by `upload-processor.ts` as the primary DOCX extractor, with `extractTextFromDOCXOnly()` (mammoth) as fallback.

### Why not a single centralized file?

The legacy `processPDFToChunks()`, `processExcelToChunks()`, etc. in `pdf-processing.ts` **were** the original centralized system — each one bundled extraction + chunking + embedding as a monolith. `upload-processor.ts` was introduced as a **new unified pipeline** that decomposes these stages consistently for all file types (extract → persist → summarize → chunk → store → embed → rollback). The old functions remain for backward compatibility. The naming of `pdf-processing.ts` was never updated during this transition.

---

## Key Files Reference

### Core Upload Pipeline

| File | Role |
|---|---|
| `src/lib/services/upload-processor.ts` | Pipeline orchestrator — coordinates all stages, owns chunking/storage/embedding logic |
| `src/lib/utils/pdf-processing.ts` | Extraction primitives for all file types (PDF, DOCX, TXT, Excel) + legacy combined functions |
| `src/lib/utils/pandoc-extraction.ts` | Pandoc DOCX→Markdown utility (Task #513) |
| `src/lib/utils/markdown-chunking.ts` | `chunkMarkdownByHeaders()` — semantic chunking on markdown headers; skips reference/bibliography sections (Task #534) |
| `src/lib/utils/token-chunking.ts` | `chunkTextByTokens()` — token-based fallback chunking |
| `services/pdf_converter/main.py` | pymupdf4llm sidecar (PDF→Markdown) with Arabic NFKC normalization + fitz image-placeholder fallback (Task #645) |
| `src/app/api/projects/[id]/documents/route.ts` | API route that includes `markdown_path` in SELECT |
| `src/components/projects/DocumentDetailPermanentPanel.tsx` | Metadata/Markdown tab UI with lazy fetch |
| `scripts/test-pandoc-docx.ts` | Manual Pandoc verification script |

### ZIP / BibTeX / RIS Import Pipeline

| File | Role |
|---|---|
| `src/lib/services/zip-import-processor.ts` | Core orchestrator: Phase 1 (batchUploadPDFs → processUpload) + Phase 2 (metadata enrichment) |
| `src/lib/services/metadata-enrichment.ts` | Phase 2: parses RIS/BibTeX from ZIP, matches to docs by title, updates metadata |
| `src/lib/utils/citation-parser.ts` | RIS and BibTeX parsers with field mapping, filename normalization |
| `src/components/upload/ZipImporter.tsx` | UI component: ZIP file selection, upload to Storage, API trigger |
| `src/app/app/import/literature/page.tsx` | Page hosting the ZipImporter + export instructions |
| `src/app/api/import/zip/start/route.ts` | API route: validates request, creates import_job, kicks off background process |
| `src/app/api/import/zip/status/[jobId]/route.ts` | API route: polls import job status/progress |
| `src/types/import.ts` | Types for import jobs, requests/responses |
| `src/types/metadata.ts` | Types for ParsedMetadata, MetadataEnvelope, CitationFileType, limits |

### Zotero Import Pipeline

| File | Role |
|---|---|
| `src/app/api/import/zotero/start/route.ts` | Core orchestrator: auth, quota, import execution, per-item processing via `processUpload()` |
| `src/app/api/import/zotero/preview/route.ts` | API: library preview (collection list + stats) |
| `src/app/api/import/zotero/status/[importId]/route.ts` | API: progress polling (in-memory state) |
| `src/lib/utils/zotero-client.ts` | Zotero API wrapper: collections, items, attachments, download, metadata extraction |
| `src/lib/utils/import-progress.ts` | In-memory import state tracking (Map-based, lost on restart) |
| `src/app/app/import/zotero/page.tsx` | UI: credentials form, library preview, import trigger |
| `src/lib/services/embedding-queue.ts` | Shared: embedding job enqueuing and completion polling |
| `src/lib/services/metadata-enrichment.ts` | `cleanMetadata()` used by Zotero; ZIP metadata matching (shared) |

---

## Task History

| Task | Date | Description |
|---|---|---|
| #509 | 2026-06-03 | PDF sidecar markdown cleanup (`ftfy` + `clean_extracted_markdown()`) |
| #510 | 2026-06-05 | Fix broken document deletion (regression from #506); companion `.md` deletion |
| #511 | 2026-06-05 | HyDE snippet in query-understanding pipeline |
| #512 | 2026-06-12 | Extend `markdown_path` to all file types (not just PDF) |
| #513 | 2026-06-18 | Pandoc DOCX→Markdown extraction utility (Step 1 — isolated, not wired) |
| #514 | 2026-06-18 | Wire Pandoc DOCX extraction into upload pipeline (Step 2) |
| #515 | 2026-06-18 | Extend markdown-aware chunking to native `.md` files |
| #517 | 2026-06-18 | Excel markdown-header-aware chunking + fix sheet header format (H1→H2) |
| #518 | 2026-06-18 | Align Zotero import with `processUpload()` pipeline (markdown persistence, single-pass extraction, async embeddings, metadata overlay) |
| #534 | 2026-06-22 | Skip reference/bibliography sections in markdown chunking (`SKIP_SECTION_HEADERS`) |
| #645 | 2026-07-21 | Fix Arabic/RTL PDF extraction: NFKC normalization of presentation-form codepoints in sidecar; fitz `get_text(sort=True)` fallback for image-placeholder PDFs; remove non-ASCII penalty in garbled-text detector; empty-content guard in summary edge function |
| #656 | 2026-08-05 | Add `doc_category` classification to document summary output (15-category enum for search filtering); generated column on `documents` table |
| #657 | 2026-08-06 | Fix doc_category bugs: add missing categories (`book`, `thesis`, `webpage`) to summary prompt, add `relevant_doc_categories` to injected examples, update TypeScript RPC types |
| #690 | 2026-12-12 | Candidate pool capped at 3 chunks per document before the global cut (query time, see `basket-retrieval.md`) |
| #693 | 2026-12-13 | `document_chunks.context_prefix` written for new uploads when `CONTEXTUAL_CHUNKS=1`; worker embeds prefix + content; no backfill |
| #694 | 2026-12-13 | Bilingual `simple \|\| german` full-text index for `content_tsv` and `title_author_tsv` |
| #695 | 2026-12-13 | Bilingual migrations applied in Prod, corpus backfilled, stemming gain measured as 0 on the current corpus |
| #696 | 2026-12-13 | Brain `doc_scope` / `constraints.project_ids` no longer narrow the search space (`DOC_SCOPE_NARROWING=1` re-enables) |

**Betriebsumzug 20.-22.12.2026 (ohne Kartennummer, Infrastruktur):** Produktion läuft auf dem
self-hosted Supabase-Stack `api.awrag.io` (Container `supabase-awrag-db-1`, Postgres 17.6,
pgvector 0.8.2, 6 Container unter `/opt/supabase-awrag`); das Cloud-Projekt ist nur noch Rückfall.
`supabase/functions/` ist gelöscht — Summary, Brain, Rerank und Answer sind Node-Module
(`src/lib/rag/*`, Provider `src/lib/ai/provider.ts`), die `AI_*`-Variablen liegen im App-Prozess.
SQL läuft über `scripts/supabase-sql.sh`; es gibt keine Management-API für diesen Stack mehr.
Der Upload-Pfad selbst blieb unverändert, nur der Funktionsname ist ein Modulpfad.

---

## Bekannte Grenzen (Stand 22.12.2026)

- **Kein Backfill für `context_prefix`.** Am 22.12.2026 tragen 5 000 von 31 236 Chunks einen Präfix
  (96 Dokumente, alle vom 17.12.2026); der Rest ist ohne Kontext gerechnet. Ein Vorher/Nachher-Vergleich
  der Retrieval-Qualität zwischen Bestand und Neu-Uploads ist damit nicht möglich, ohne neu zu
  embedden. Der Umzug auf den self-hosted Stack hat daran nichts geändert — die Grenze ist der
  fehlende Backfill, nicht die Datenbank. Bulk-Neu-Embedding läuft über
  `scripts/embedding-worker-*.ts`, nicht mehr über die Management-API (die es für diesen Stack nicht
  gibt); Statements in Batches bleiben trotzdem sinnvoll, damit ein Abbruch nicht den halben Korpus
  in einem Zustand hinterlässt.
- **Der Nutzen des Präfixes ist gemessen — und er ist negativ.** Auf identischen Kontexten kostet
  das Präfix (Dateiname + Summary-Kopf + Abschnittsheader) **13,6 pp Recall** (CI [−23,9; −3,4],
  p=0,006), Beleg `evals/report-baseline-2026-12.md` §2, Übersicht `evals/STATUS.md`. Ursache ist
  die Bauart: der Summary-Kopf ist bei allen Chunks eines Dokuments gleich und verwässert das
  abschnittsspezifische Signal. Deshalb bleibt `CONTEXTUAL_CHUNKS` aus. Der Satz lautet also nicht
  „schaltet sich zu“, sondern: der Pfad existiert, ist gemessen und wird bewusst nicht benutzt.
- **Der Stemming-Gewinn auf dem heutigen Korpus ist 0 messbar** (siehe Lexical Index oben). Der
  bilinguale Index ist die Voraussetzung für deutsche Flexion, kein belegter Qualitätsgewinn.
- **Chunks ohne Embedding: 0** — gemessen **22.12.2026** auf dem self-hosted Stack: 640 Dokumente,
  31 236 Chunks, 0 ohne `embedding`, 0 Dokumente ohne `summary_embedding`. Die 184 offenen Chunks
  waren alle vom hängenden `ecoinvent_3-12_lcia_implementation.pdf`; das Dokument ist gelöscht, damit
  sind sie weg. In `embedding_jobs` stehen weiterhin 77 Zeilen mit Status `failed` (Historie, teils
  ohne zugehöriges Dokument). Es gibt keinen automatischen Retry: ein einzelner fehlgeschlagener Job
  bleibt dauerhaft liegen und wird nur durch Neu-Upload ersetzt.
- **Das Summary-Modell ist nicht im Repo festgelegt.** `src/lib/rag/document-summary.ts` liest
  `AI_MODEL_ID` / `AI_SERVICE_URL` aus der App-Env (`/var/www/awrag.io/.env.production.local`; bis
  20.12.2026 aus `.env.functions`). Welches Modell dort aktuell läuft, ist in diesem Dokument bewusst
  nicht behauptet, weil es aus dem Repo nicht belegbar ist.
- **Ob ein fehlgeschlagenes Summary den Upload killt, hängt am Summary-Modul.** Das Modul antwortet
  mit `fallback:true` und extractivem Text statt zu werfen; nur ein harter Fehler im Aufrufer (z. B.
  Rollback wegen Storage oder Chunk-Validierung) führt zum Abbruch. Provider-Timeout: **60 s**
  (`document-summary.ts:88`; die Edge Function hatte 30 s) — danach greift der Fallback.

---

*Last updated: 2026-12-22 (Betriebsumzug: Prod-DB ist der self-hosted Container `supabase-awrag-db-1`
hinter `api.awrag.io`, keine Edge Functions mehr; Zahlen neu gemessen. Vorher 2026-12-20: Edge-Exit,
Summary als Modul `src/lib/rag/document-summary.ts`, Storage-RLS-Hinweis.) · Covers Tasks #509–#716 ·
Import pipelines documented 2026-06-18*
