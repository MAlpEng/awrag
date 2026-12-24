"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/docs/CodeBlock";
import { SearchPathDiagram } from "@/components/diagrams/SearchPathDiagram";
import {
  ArrowRight,
  Check,
  Cpu,
  FileText,
  FileUp,
  FolderTree,
  KeyRound,
  Minus,
  PenLine,
  Search,
  Terminal,
} from "lucide-react";

/* Die Snippets nennen URL und Key woertlich statt ueber eine Konstante: ein
   kopierter Block muss ohne Interpolation stimmen, und ein Leser soll im
   Snippet sehen, wohin der Aufruf geht. Der Preis ist, dass eine neue URL an
   vier Stellen steht — das faellt beim ersten Snippet auf, nicht erst live. */
const KEY_PAGE = "/app/settings/api-keys";

const claudeSnippet = `export AWRAG_KEY="rbx_…"

claude mcp add --transport http awrag \\
  https://awrag.io/api/v1/mcp \\
  --header "Authorization: Bearer $AWRAG_KEY"

claude mcp list`;

const cursorSnippet = `{
  "mcpServers": {
    "awrag": {
      "url": "https://awrag.io/api/v1/mcp",
      "headers": { "Authorization": "Bearer \${env:AWRAG_KEY}" }
    }
  }
}`;

const n8nSnippet = `{
  "query": "creep life of P91 at 600 C",
  "project_ids": [],
  "limit": 5
}`;

const curlSnippet = `curl -s https://awrag.io/api/v1/search \\
  -H "Authorization: Bearer $AWRAG_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "What creep life does P91 have at 600 C?",
    "project_ids": [],
    "limit": 5
  }'`;

/* Schreibweg: das Tool nimmt die Datei inline (bis 4 MB), die REST-Route den
   Rest bis 50 MB. Beide Beispiele sind woertlich kopierbar; `$AWRAG_KEY` kommt
   aus der Shell wie in den Lesebeispielen oben. */
const addFileSnippet = `{
  "filename": "bericht.pdf",
  "content_base64": "JVBERi0xLjQKJcfsj6IK…",
  "project_name": "Recherche",
  "idempotency_key": "bericht-2026-12-23"
}`;

const addMarkdownSnippet = `{
  "title": "Notizen zur Kriechfestigkeit",
  "content_md": "## P91\\n\\nHielt 100.000 h.",
  "project_name": "Recherche"
}`;

const uploadSnippet = `curl -i https://awrag.io/api/v1/documents/file \\
  -H "Authorization: Bearer $AWRAG_KEY" \\
  -F "file=@bericht.pdf" \\
  -F "project_name=Recherche"`;

const uploadResponseSnippet = `HTTP/2 202
location: /api/v1/documents/6f1c2a7e-…
…other headers omitted…

{
  "success": true,
  "data": {
    "id": "6f1c2a7e-…",
    "project_id": "9b02f4a1-…",
    "status": "processing",
    "original_name": "bericht.pdf"
  }
}`;

/* Zahlen und Typen aus dem Code, nicht aus dem Gedaechtnis: die Endungen sind
   ALLOWED_UPLOAD_EXTENSIONS (src/lib/api/document-ingest.ts), die Grenzen
   ADD_FILE_MAX_BYTES (4 MB) und MAX_AGENT_UPLOAD_MB (50 MB, ueberschreibbar). */
const writeLimits: Array<{ term: string; value: string }> = [
  { term: "Per tool call", value: "4 MB decoded. Anything larger is rejected with the REST route in the message." },
  { term: "Per REST upload", value: "50 MB (MAX_AGENT_UPLOAD_MB on a self-hosted install)." },
  { term: "File types", value: "pdf, docx, doc, txt, md, markdown, xlsx, xls, csv." },
  { term: "Processing", value: "Asynchronous. 202 means accepted, not searchable: poll the status resource until it reads completed." },
  { term: "Pages and sections", value: "Only for documents uploaded from 23 December 2026 on. Older chunks keep no page or section." },
  { term: "Scope", value: "Both write tools need documents:write. A key without scopes has it." },
];

const tools = [
  {
    icon: Search,
    name: "search",
    purpose: "Hybrid search over your documents. Returns the matching chunks with document and project names.",
    scope: "search",
  },
  {
    icon: FolderTree,
    name: "list_projects",
    purpose: "Your projects with their document counts, so an agent can narrow a query first.",
    scope: "projects:read",
  },
  {
    icon: FileText,
    name: "list_documents",
    purpose: "The documents of one project, newest first, with status and summary.",
    scope: "documents:read",
  },
  {
    icon: Cpu,
    name: "get_document",
    purpose: "The markdown text of one document, clipped to a character budget you pass in.",
    scope: "documents:read",
  },
  {
    icon: PenLine,
    name: "add_markdown",
    purpose: "Writes a Markdown text into the library as a document, with title, project and optional source URL.",
    scope: "documents:write",
  },
  {
    icon: FileUp,
    name: "add_file",
    purpose: "Uploads a real file (PDF, DOCX, XLSX, MD, CSV, …) from the chat, sent as base64. Capped at 4 MB.",
    scope: "documents:write",
  },
];

const limits = [
  "Two write tools and no more. An agent can add a document; renaming, moving and deleting are not exposed over MCP in this release.",
  "API key authentication only. There is no OAuth flow yet, so clients that cannot send a static header (ChatGPT connectors, Claude.ai web connectors) cannot connect today.",
  "No answer generation over MCP. The tools return passages; writing the answer stays with the client model.",
  "A key sees only the projects of the account that created it, and only the projects its allowlist names when one is set.",
  "Uploads are capped: 4 MB per tool call, 50 MB over the REST route. Above that, split the file or upload it in the app.",
];

export function ConnectClientsContent() {
  const foldRef = useRef<HTMLDetailsElement | null>(null);

  /* Ein Deep-Link auf #path oder #write soll den Aufklapper oeffnen; sonst
     steht der Leser vor einer geschlossenen Leiste und haelt den Abschnitt
     fuer verschwunden. Kein Zustandsspeicher: nach dem Schliessen bleibt zu. */
  useEffect(() => {
    const openForHash = () => {
      const { hash } = window.location;
      if (foldRef.current && (hash === "#path" || hash === "#write")) {
        foldRef.current.open = true;
      }
    };
    openForHash();
    window.addEventListener("hashchange", openForHash);
    return () => window.removeEventListener("hashchange", openForHash);
  }, []);

  return (
    <>
      {/* Hero-Block: Papier + Punkt-Raster, kein Gradient, kein Glow */}
      <div className="hero-block mb-12 overflow-hidden rounded-surface p-8 md:p-14">
        <div className="text-center">
          <div className="mb-6">
            <Badge variant="secondary">
              <Terminal className="mr-2 inline h-4 w-4 text-[var(--ink-2)]" aria-hidden="true" />
              Model Context Protocol
            </Badge>
          </div>
          <h1 className="t-display-1 mx-auto mb-4 max-w-[18ch]">Connect your agent</h1>
          <p className="t-lead mx-auto mb-8 max-w-[58ch]">
            One endpoint, one key, any MCP-capable client. Claude Code, Cursor, n8n or a plain curl
            call: the agent searches your own documents and gets the passages back.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href={KEY_PAGE}>
              <Button>
                <KeyRound className="mr-2 h-4 w-4" />
                Create an API key
              </Button>
            </Link>
            <a href="#clients">
              <Button variant="secondary">See the snippets</Button>
            </a>
          </div>
        </div>
      </div>

      {/* Schritt 1 */}
      <section className="mb-12">
        <h2 className="t-section mb-2">Step 1: a key</h2>
        <p className="t-lead mb-8 max-w-[62ch]">
          Keys start with <span className="t-mono">rbx_</span> and are shown once, at the moment you
          create them.
        </p>
        <div className="grid grid-cols-1 gap-[var(--grid-gap)] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-3">Where it comes from</h3>
            <p className="t-body-s mb-4">
              Open{" "}
              <Link href={KEY_PAGE} className="font-semibold text-[var(--accent-text)] hover:underline">
                Settings → API keys
              </Link>{" "}
              in the app, create a key and copy it. Store it where your client keeps secrets; the
              snippets below read it from <span className="t-mono">$AWRAG_KEY</span>.
            </p>
            <p className="t-caption">
              A key from the dashboard carries full access today. The API knows the scopes{" "}
              <span className="t-mono">search</span>, <span className="t-mono">projects:read</span>{" "}
              and <span className="t-mono">documents:read</span>; a key without scopes is treated as
              full access, so a fresh key covers everything on this page.
            </p>
          </div>

          <div className="rounded-surface border border-[var(--edge)] bg-[var(--surface)] p-6">
            <h3 className="t-h4 mb-3">One endpoint for all of them</h3>
            <p className="t-body-s mb-4">
              The MCP endpoint speaks Streamable HTTP and is stateless. Every client gets the same
              URL:
            </p>
            <CodeBlock code="https://awrag.io/api/v1/mcp" language="text" title="MCP endpoint" />
            <p className="t-caption mt-4">
              REST clients can skip MCP entirely and post to{" "}
              <span className="t-mono">/api/v1/search</span>. Both paths read the same corpus.
            </p>
          </div>
        </div>
      </section>

      {/* Schritt 2: Snippets je Client */}
      <section id="clients" className="mb-12">
        <h2 className="t-section mb-2">Step 2: your client</h2>
        <p className="t-lead mb-8 max-w-[62ch]">
          Pick your tool and paste the block. Each one only needs the endpoint and the bearer token.
        </p>

        <div className="grid grid-cols-1 gap-[var(--grid-gap)] lg:grid-cols-2">
          <div className="flex flex-col rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-2">Claude Code</h3>
            <p className="t-body-s mb-2">
              One command registers the server, the second one proves it landed.
            </p>
            <CodeBlock code={claudeSnippet} language="bash" title="terminal" />
            <p className="t-caption mt-4">
              The header is sent on every request, so the key never has to live in the client config.
            </p>
          </div>

          <div className="flex flex-col rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-2">Cursor</h3>
            <p className="t-body-s mb-2">
              Add the server to <span className="t-mono">.cursor/mcp.json</span>, project or global.
            </p>
            <CodeBlock code={cursorSnippet} language="json" title=".cursor/mcp.json" />
            <p className="t-caption mt-4">
              Cursor resolves <span className="t-mono">${"{env:AWRAG_KEY}"}</span> from your shell,
              so the key stays out of the file.
            </p>
          </div>

          <div className="flex flex-col rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-2">n8n</h3>
            <p className="t-body-s mb-2">
              Take the <strong className="text-[var(--ink)]">MCP Client Tool</strong> node, transport
              HTTP Streamable, endpoint{" "}
              <span className="t-mono">https://awrag.io/api/v1/mcp</span>, authentication{" "}
              <strong className="text-[var(--ink)]">Header Auth</strong> with name{" "}
              <span className="t-mono">Authorization</span> and value{" "}
              <span className="t-mono">Bearer rbx_…</span>.
            </p>
            <p className="t-body-s mb-2">
              Without an MCP node, an HTTP Request node on the REST endpoint does the same job with
              this body:
            </p>
            <CodeBlock code={n8nSnippet} language="json" title="HTTP Request body" />
            <p className="t-caption mt-4">
              An empty <span className="t-mono">project_ids</span> searches every folder in the
              account. Fill it with ids from <span className="t-mono">list_projects</span> to narrow.
            </p>
          </div>

          <div className="flex flex-col rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-2">curl</h3>
            <p className="t-body-s mb-2">
              The plain REST call, for scripts and a quick sanity check.
            </p>
            <CodeBlock code={curlSnippet} language="bash" title="terminal" />
            <p className="t-caption mt-4">
              The response groups chunks by document. A 401 means the key is wrong or revoked, a 403
              means the key may not read the project you asked for.
            </p>
          </div>
        </div>
      </section>

      {/* Was der Agent kann */}
      <section className="mb-12">
        <h2 className="t-section mb-2">What the agent can do</h2>
        <p className="t-lead mb-8 max-w-[62ch]">
          Six tools, one row each: four that read, two that write. Most clients show them with a
          server prefix, for example <span className="t-mono">mcp__awrag__search</span>.
        </p>

        <div className="overflow-x-auto rounded-surface border border-[var(--card-edge)] bg-[var(--card)] px-4 [box-shadow:var(--inner),var(--shadow-s)]">
          <table className="min-w-full">
            <thead>
              <tr className="border-b border-[var(--edge)]">
                <th className="t-label py-2 pr-4 text-left">Tool</th>
                <th className="t-label py-2 pr-4 text-left">What it returns</th>
                <th className="t-label py-2 text-left">Scope</th>
              </tr>
            </thead>
            <tbody>
              {tools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <tr key={tool.name} className="border-b border-[var(--card-hair)] last:border-b-0">
                    <td className="py-3 pr-4 align-top">
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4 flex-shrink-0 text-[var(--ink-3)]" aria-hidden="true" />
                        <span className="t-mono text-[var(--ink)]">{tool.name}</span>
                      </span>
                    </td>
                    <td className="t-body-s py-3 pr-4 align-top">{tool.purpose}</td>
                    <td className="t-mono py-3 align-top text-[var(--ink-2)]">{tool.scope}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="t-caption mt-3">
          A key without scopes is treated as full access. If a scope is missing, the tool answers
          with <span className="t-mono">Missing scope: …</span> instead of an empty result.
        </p>
      </section>

      {/* Unter der Haube: der Einstieg ist vorbei, ab hier wird es genau */}
      <section id="under-the-hood" className="nerd-zone mb-12">
        <p className="t-label nerd-kicker">Under the hood</p>
        <h2 className="t-section mb-3">Short version first. Then the wiring.</h2>
        <p className="t-lead mb-4 max-w-[62ch]">
          Your agent needs two things from you: one endpoint and one key. It asks a question and
          gets passages back, each with the document and the page it came from. Nothing below
          changes that.
        </p>
        <p className="t-body-s max-w-[62ch]">
          What follows is the long version: twelve stages from upload to cited answer, two
          retrieval channels that run side by side, and the way back in for what the agent learned.
          Written for the reader who would rather check the machine than trust the brochure.
        </p>

        <details id="pipeline" className="nerd-fold mt-8" ref={foldRef}>
          <summary>
            <span className="nerd-fold-title">The machine, stage by stage</span>
            <span className="nerd-fold-meta">12 stages · 2 directions · the write path</span>
            <span className="nerd-fold-icon" aria-hidden="true" />
          </summary>
          <div className="nerd-fold-body">

      {/* Suchweg: was mit der Frage passiert */}
      <section id="path" className="mb-12">
        <h2 className="t-section mb-2">What happens to a document and to a question</h2>
        <p className="t-lead mb-8 max-w-[62ch]">
          Both directions of the same library. A document enters through one ingest pipeline and
          ends as chunks in one table; a question leaves through two retrieval channels running side
          by side, joined by rank. Every stage below is taken from the running service.
        </p>
        <SearchPathDiagram />
      </section>

      {/* Schreibweg: Tool bis 4 MB, multipart bis 50 MB */}
      <section id="write" className="mb-0">
        <h2 className="t-section mb-2">Write to your library</h2>
        <p className="t-lead mb-8 max-w-[62ch]">
          Reading is half the job. What an agent learns in the chat is worth nothing a week later
          unless it can put the file back. This is the way back in.
        </p>

        <div className="grid grid-cols-1 gap-[var(--grid-gap)] lg:grid-cols-2">
          <div className="flex flex-col rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-2">Small files: the two tools</h3>
            <p className="t-body-s mb-2">
              <span className="t-mono">add_file</span> takes the bytes inline. Any agent that can
              read an attachment can call it; the arguments look like this:
            </p>
            <CodeBlock code={addFileSnippet} language="json" title="add_file arguments" />
            <p className="t-caption mt-4">
              <span className="t-mono">content_base64</span> is the file itself, one line, no{" "}
              <span className="t-mono">data:</span> prefix,{" "}
              <span className="t-mono">base64 -w0 bericht.pdf</span> on Linux. Pass either{" "}
              <span className="t-mono">project_id</span> or{" "}
              <span className="t-mono">project_name</span>, never both.
            </p>
            <p className="t-body-s mt-6 mb-2">
              Text needs no base64: <span className="t-mono">add_markdown</span> takes the Markdown
              itself, headings included.
            </p>
            <CodeBlock code={addMarkdownSnippet} language="json" title="add_markdown arguments" />
            <p className="t-caption mt-4">
              The headings in <span className="t-mono">content_md</span> become the sections a later
              search cites, so keep them in the text.
            </p>
          </div>

          <div className="flex flex-col rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-2">Big files: the REST route</h3>
            <p className="t-body-s mb-2">
              Everything above 4 MB goes over multipart: same key, same pipeline, no MCP in the
              middle.
            </p>
            <CodeBlock code={uploadSnippet} language="bash" title="terminal" />
            <p className="t-body-s mt-4 mb-2">
              The answer is an acceptance, not a finished document:
            </p>
            <CodeBlock code={uploadResponseSnippet} language="http" title="202 response" />
            <p className="t-caption mt-4">
              <span className="t-mono">Location</span> points at the status resource. Poll{" "}
              <span className="t-mono">{"GET /api/v1/documents/{id}"}</span> with the same key until{" "}
              <span className="t-mono">status</span> reads{" "}
              <span className="t-mono">completed</span>. Only then the document is searchable.
            </p>
          </div>
        </div>

        <div className="mt-[var(--grid-gap)] rounded-surface border border-[var(--edge)] bg-[var(--surface)] p-6">
          <h3 className="t-h4 mb-4">Limits, before you hit them</h3>
          <dl className="m-0 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
            {writeLimits.map((item) => (
              <div key={item.term} className="contents">
                <dt className="t-label text-[var(--ink-3)]">{item.term}</dt>
                <dd className="t-body-s m-0 text-[var(--ink-2)]">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="t-body-s mt-6 max-w-[62ch]">
          What to hand your agent: the endpoint and the key. It picks the right path on its own,
          because both tool descriptions name their size limit and the way around it. The snippets
          above are for you, and for an agent that has a shell.
        </p>
      </section>
          </div>
        </details>
      </section>

      {/* Grenzen, ehrlich */}
      <section className="mb-12 rounded-surface border border-[var(--card-edge)] bg-[var(--surface)] p-6 md:p-8">
        <h2 className="t-h3 mb-1">What it does not do</h2>
        <p className="t-caption mb-6">Said plainly, because nobody reads the fine print.</p>
        <ul className="space-y-3">
          {limits.map((item) => (
            <li key={item} className="flex items-start gap-3">
              <Minus className="mt-1 h-4 w-4 flex-shrink-0 text-[var(--ink-3)]" aria-hidden="true" />
              <span className="t-body-s text-[var(--ink-2)]">{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Abschluss */}
      <section className="mb-6 flex flex-wrap items-center gap-3 rounded-surface border border-[var(--edge)] bg-[var(--surface)] p-6 md:p-8">
        <Check className="h-5 w-5 flex-shrink-0 text-[var(--success)]" aria-hidden="true" />
        <p className="t-body m-0 flex-1 text-[var(--ink-2)]">
          Create the key, paste one block, and the agent searches documents you have already
          uploaded. Nothing else to install. Questions about connecting? Write to{" "}
          <a href="mailto:contact@awrag.io" className="font-semibold text-[var(--accent-text)] hover:underline">
            contact@awrag.io
          </a>
          .
        </p>
        <Link href={KEY_PAGE}>
          <Button variant="outline" className="whitespace-nowrap">
            Create an API key
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Link>
      </section>
    </>
  );
}
