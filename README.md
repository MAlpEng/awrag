# awRAG

awRAG is a self-hostable document search and retrieval platform. You upload a
document once, and every client you connect gets cited retrieval over that corpus
instead of over a chat window. It runs on a Next.js app plus a Postgres/pgvector
database, and it serves any OpenAI-compatible model you configure.

This repository is the **source code** of awRAG, published under the GNU Affero
General Public License v3 only (AGPL-3.0-only, see [`LICENSE`](LICENSE)).

## What this is

- A Next.js application (App Router, TypeScript) with Postgres/pgvector behind it:
  upload, parsing, chunking, embedding, hybrid search (vector + lexical), optional
  rerank, and a cited answer layer.
- A browser extension (`chrome-extension/`, Manifest V3) that talks to the app's
  REST API, so retrieval works next to the AI tool you already use.
- The database schema and search functions as SQL migrations
  (`supabase/migrations/`), written for a self-hosted Supabase stack.
- A REST API under `/api/v1/` (`search`, `generate`, `answer`, `projects`, `keys`,
  `mcp`, `health`) and an MCP endpoint, so non-browser clients use the same corpus.

## What this is not

- **Not a hosted service.** There is no instance to sign up for through this
  repository, no account, no billing, no SLA and no support contract. You run it
  yourself or you do not run it.
- **Not a drop-in binary.** A working instance needs a Postgres with pgvector, a
  Supabase-compatible stack (Auth, REST, Storage), an embedding HTTP service and an
  OpenAI-compatible chat/completions endpoint that you configure with your own key.
- **Not a model.** Language-model calls (query understanding, reranking, answer
  generation) go to your configured endpoint. No weights and no inference server
  come with this repository.

## Requirements

- Node.js 18+ and npm for the app.
- Postgres with the `vector` extension, or the Supabase services from the
  self-host stack. Migrations are in `supabase/migrations/`.
- An **embedding service**: any HTTP service exposing `POST /embed`
  (`{"texts": [...]}` -> `{"embeddings": [[...]], "model": ..., "dimensions": 768}`),
  `GET /health` and bearer-token auth, configured through `EMBEDDING_SERVICE_URL`
  and `EMBEDDING_API_KEY`. Vectors must be 768-dimensional; anything else is a
  hard error in the app.
- An OpenAI-compatible endpoint for the language-model parts: `AI_SERVICE_URL`,
  `AI_SERVICE_KEY`, `AI_MODEL_ID`, `AI_PROVIDER`.
- A PDF conversion service for ingestion: `services/pdf_converter/` (Python,
  FastAPI + PyMuPDF).

## Self-host quickstart

```bash
# 1. Database: bring up the Supabase-compatible stack (see docs/self-host/README.md)
# 2. Configure: cp .env.example .env.local, then fill in URLs and your own keys
# 3. Create an API key: start the app, sign up, open Settings -> API keys
# 4. Start: npm install && npm run build && npm run start
```

The step-by-step guide, including migrations and sidecars, is in
[`docs/self-host/`](docs/self-host/README.md). Health check:
`curl -s http://127.0.0.1:3000/api/v1/health`.

## Documentation in this repository

| File | Content |
|---|---|
| `docs/self-host/` | self-host quickstart: stack, env, sidecars, first key |
| `docs/document_upload_pipeline.md` | ingestion: parse, summarize, chunk, embed |
| `docs/basket-retrieval.md` | retrieval: stage 1 basket, stage 2 hybrid search, rerank |
| `CONTRIBUTING.md` | how to contribute, DCO sign-off, no CLA |
| `SECURITY.md` | how to report a vulnerability privately |
| `TRADEMARK.md` | the name and logo are not covered by the license |
| `NOTICE` | third-party licenses of the runtime dependencies |

## License and source offer

awRAG is licensed under the **AGPL-3.0-only**. You may run, modify and
redistribute it, including over a network, under the terms of that license. In
particular, AGPL section 13 applies: if you run a modified version as a network
service, users interacting with it must be offered the Corresponding Source of
your modified version.

For the unmodified program, the Corresponding Source is this repository:

- https://github.com/MAlpEng/awrag

If you obtained a running instance from someone else and cannot reach the source,
ask that operator for it; that obligation is theirs under AGPL section 13, not a
support promise from the authors of this repository.

The name "awRAG", the domain awrag.io and the logo are not licensed with the
code. A fork is welcome to say "based on awRAG"; it must not present itself as
awRAG. Details: [`TRADEMARK.md`](TRADEMARK.md).

## Contributing

Contributions are welcome under the rules in [`CONTRIBUTING.md`](CONTRIBUTING.md):
DCO (`git commit -s`), inbound = outbound, no CLA. There is no support commitment
and no SLA.
