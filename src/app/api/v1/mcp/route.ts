import { createMcpHandler } from 'mcp-handler';
import { z } from 'zod/v4';
import { createHash } from 'crypto';
import { validateApiKeyFromDb, hasScope } from '@/lib/api-keys';
import {
  INTERNAL_CALL_HEADER,
  INTERNAL_CALL_TOKEN,
  checkApiKeyRateLimit,
  isInternalCall,
  readApiRateLimit,
} from '@/lib/rate-limit';
import type { McpServer, StandardSchemaWithJSON } from '@modelcontextprotocol/server';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  fileExtension,
  isAllowedUploadName,
} from '@/lib/api/document-ingest';

// MCP auth is API-key only: OAuth is deliberately not accepted here.

const SERVER_INFO = { name: 'awrag-mcp', version: '2.0.0' };

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

/**
 * zod@3.25.76 ships the v4 API under `zod/v4` but does not implement
 * `~standard.jsonSchema` (added in zod 4.2), which is the property this SDK's
 * StandardSchemaWithJSON input type requires. The SDK falls back to
 * `z.toJSONSchema()` at runtime, so the schemas are advertised correctly; only
 * the compile-time type needs the cast. Upgrading zod is out of scope for this
 * card (repo-wide runtime change).
 */
function mcpSchema<T extends z.ZodType>(schema: T): StandardSchemaWithJSON {
  return schema as unknown as StandardSchemaWithJSON;
}

interface McpCredential {
  token: string;
  userId: string;
  keyId?: string;
  scopes: string[];
  projectIds: string[] | null;
}

function jsonResponse(
  status: number,
  payload: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', ...corsHeaders, ...extraHeaders },
  });
}

async function resolveCredential(request: Request): Promise<McpCredential | Response> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse(401, { success: false, error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    return jsonResponse(401, { success: false, error: 'Empty Bearer token' });
  }

  const keyResult = await validateApiKeyFromDb(token);
  if (!keyResult.isValid || !keyResult.userId) {
    return jsonResponse(401, { success: false, error: keyResult.error || 'Invalid API key' });
  }

  return {
    token,
    userId: keyResult.userId,
    keyId: keyResult.keyId,
    scopes: keyResult.scopes ?? [],
    projectIds: keyResult.projectIds ?? null,
  };
}

/**
 * Base for the internal fetch. Never go through the public edge: behind nginx
 * `request.url` carries the public host, and `http://awrag.io` answers 301, which
 * breaks a POSTed JSON body (observed live 2026-12-23: tool calls failed with
 * "fetch failed" while `http://127.0.0.1:3000` answered 200).
 */
function internalBase(): string {
  const explicit = process.env.INTERNAL_API_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  return `http://127.0.0.1:${process.env.PORT ?? 3000}`;
}

async function callApi(
  request: Request,
  credential: McpCredential,
  path: string,
  init?: RequestInit,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; body: any; location: string | null }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${credential.token}`,
    // Mark the same-instance REST call (`x-awrag-internal-call`) so it does
    // not count a second time.
    [INTERNAL_CALL_HEADER]: INTERNAL_CALL_TOKEN,
  };
  // Only string bodies are JSON. A FormData body must keep the multipart
  // boundary fetch() generates, so it never gets an explicit content-type.
  if (init?.method === 'POST' && typeof init.body === 'string') {
    headers['content-type'] = 'application/json';
  }
  if (extraHeaders) Object.assign(headers, extraHeaders);

  const url = `${internalBase()}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch (err) {
    console.error('[MCP] internal fetch failed', { url, method: init?.method ?? 'GET', publicUrl: request.url, err: String(err) });
    throw err;
  }
  const body = await res.json().catch(() => null);
  return { status: res.status, body, location: res.headers.get('location') };
}

function apiErrorText(status: number, body: unknown): string {
  const message =
    body && typeof body === 'object' && 'error' in body
      ? String((body as { error?: unknown }).error)
      : 'Request failed';
  return `API error ${status}: ${message}`;
}

function clip(text: string, max: number): { text: string; truncated: boolean } {
  return text.length > max
    ? { text: text.slice(0, max), truncated: true }
    : { text, truncated: false };
}

const SHORT_ID_LENGTH = 8;

/** Compare headings and chunk text without markdown emphasis or extra whitespace. */
function normalizeForCompare(text: string): string {
  return text.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
}

const CHUNK_KINDS = ['text', 'table', 'code', 'heading', 'list', 'image'] as const;
const KIND_LABELS: Record<string, string> = { table: '[Tabelle]', code: '[Code]', image: '[Bild]' };

/** Unknown values in a caller-supplied `kinds` filter, empty when all are valid. */
export function unknownChunkKinds(kinds: string[] | undefined): string[] {
  if (!kinds) return [];
  const allowed = new Set<string>(CHUNK_KINDS);
  return kinds.filter((kind) => !allowed.has(kind));
}

/**
 * Applies the optional `kinds` filter to the API response. Documents without a
 * matching chunk drop out; kept documents only carry the chunks that matched.
 */
export function filterDocsByKinds(docs: SearchApiDocument[], kinds?: string[]): SearchApiDocument[] {
  if (!kinds || kinds.length === 0) return docs;
  const allowed = new Set(kinds);
  return docs
    .map((doc) => ({
      ...doc,
      matching_chunks: (doc.matching_chunks ?? []).filter(
        (chunk) => typeof chunk.kind === 'string' && allowed.has(chunk.kind)
      ),
    }))
    .filter((doc) => (doc.matching_chunks?.length ?? 0) > 0);
}

/**
 * Markdown for the `search` tool. Every document section carries its id (short
 * form, plus the full id in parentheses so the model can hand it to
 * `get_document`); every chunk is prefixed with its provenance — `S. <page>`
 * when the source had a page, plus the section path (`S. 12 · Kapitel A`).
 * Pure and exported so it can be probed offline.
 */
export function formatSearchResult(
  docs: SearchApiDocument[],
  total: number
): { text: string; truncated: boolean } {
  let truncated = false;
  const sections = docs.map((doc) => {
    const id = doc.document_id?.trim();
    const title = `### ${doc.document_name ?? 'Unknown'}`;
    const heading = id ? `${title} · \`${id.slice(0, SHORT_ID_LENGTH)}\` (${id})` : title;
    const chunks = (doc.matching_chunks ?? []).map((chunk) => {
      const clipped = clip(chunk.content ?? '', 600);
      if (clipped.truncated) truncated = true;
      const page = typeof chunk.page === 'number' && chunk.page > 0 ? `S. ${chunk.page}` : '';
      // Heading text is stored raw, markdown emphasis included. Strip it for display,
      // and drop the section when the chunk text already opens with that heading
      // (header-aware chunking keeps the heading line in the content).
      const section =
        typeof chunk.section === 'string'
          ? chunk.section
              .replace(/\*\*/g, '')
              .replace(/__/g, '')
              .replace(/^[*_]+/, '')
              .replace(/[*_]+$/, '')
              .trim()
          : '';
      const sectionInText =
        section.length > 0 &&
        normalizeForCompare(clipped.text).includes(normalizeForCompare(section));
      const reference = [page, sectionInText ? '' : section].filter(Boolean).join(' · ');
      const label = typeof chunk.kind === 'string' ? KIND_LABELS[chunk.kind] : undefined;
      const prefix = label ? `${label} ` : '';
      return `${prefix}${reference ? `${reference} · ` : ''}${clipped.text}`;
    });
    return [
      heading,
      `project: ${doc.project_name ?? 'unknown'} · chunks: ${chunks.length}`,
      ...chunks,
    ].join('\n\n');
  });
  const header = `total: ${total} · shown: ${docs.length}${truncated ? ' · truncated' : ''}`;
  return {
    text: docs.length === 0 ? `${header}\n\nno results` : [header, ...sections].join('\n\n'),
    truncated,
  };
}

interface SearchApiDocument {
  document_id?: string;
  document_name?: string;
  project_name?: string;
  matching_chunks?: Array<{ content?: string; page?: number | null; section?: string | null; kind?: string | null }>;
}

interface ProjectListRow {
  id: string;
  name: string;
  document_count?: number;
}

interface DocumentListRow {
  id: string;
  original_name: string;
  status: string;
  doc_category?: string | null;
  document_summary?: string | null;
}

const searchSchema = z.object({
  query: z.string().min(1),
  project_ids: z.array(z.string()).optional(),
  limit: z.number().int().min(1).max(20).optional(),
  brain: z.boolean().optional(),
  kinds: z.array(z.string()).optional(),
});

const listProjectsSchema = z.object({});

const listDocumentsSchema = z.object({
  project_id: z.string().min(1),
  limit: z.number().int().min(1).max(50).optional(),
});

const getDocumentSchema = z.object({
  document_id: z.string().min(1),
  max_chars: z.number().int().min(1).max(50000).optional(),
});

const addMarkdownSchema = z.object({
  project_id: z.string().min(1).optional(),
  project_name: z.string().min(1).max(100).optional(),
  title: z.string().min(1).max(300),
  content_md: z.string().min(1).max(2_000_000),
  source_url: z.string().max(2000).optional(),
  external_id: z.string().max(255).optional(),
});

/**
 * `add_file` limit, decoded bytes. Base64 inflates by 4/3, so a 4 MB file
 * arrives as ~5.6 M characters; the request body itself is still parsed by the
 * framework, but nothing beyond this limit is ever decoded or allocated.
 */
export const ADD_FILE_MAX_BYTES = 4 * 1024 * 1024;

/** The schema cap only exists to bound the string; the real gate is the 4 MB check. */
const ADD_FILE_MAX_BASE64_CHARS = 48_000_000;

const MULTIPART_ENDPOINT = 'https://awrag.io/api/v1/documents/file';

/** Instruction the model needs when a file is too large for this tool. */
export const LARGE_FILE_HINT = `Larger files must go over the REST upload: POST ${MULTIPART_ENDPOINT} with multipart/form-data, field \`file\` (max 50 MB, same Bearer API key).`;

const addFileSchema = z.object({
  filename: z.string().min(1).max(300),
  content_base64: z.string().min(1).max(ADD_FILE_MAX_BASE64_CHARS),
  project_id: z.string().min(1).optional(),
  project_name: z.string().min(1).max(100).optional(),
  idempotency_key: z.string().min(1).max(255).optional(),
});

/**
 * Size of the decoded bytes of a base64 string, without decoding it. Padding
 * characters do not stand for bytes, hence the subtraction.
 */
export function decodedBase64Size(base64: string): number {
  const clean = base64.replace(/\s+/g, '');
  if (clean.length === 0) return 0;
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;
  return Math.floor((clean.length * 3) / 4) - padding;
}

/** Strips whitespace and rejects anything that is not plain base64. */
export function normalizeBase64(base64: string): { value: string } | { error: string } {
  const clean = base64.replace(/\s+/g, '');
  if (clean.length === 0) return { error: 'content_base64 is empty' };
  if (clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) {
    return {
      error:
        'content_base64 is not valid base64 (standard alphabet, no data: URL prefix, length a multiple of 4).',
    };
  }
  return { value: clean };
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
};

/** Field name of the upload in the multipart request to the REST route. */
const ADD_FILE_FIELD = 'file';

/**
 * Idempotency key for a write: the caller's stable id when it has one, otherwise a
 * hash of the payload so a retried tool call does not create a second document.
 */
function idempotencyKeyFor(args: { content_md: string; title: string; project_id?: string; project_name?: string; external_id?: string }): string {
  const explicit = args.external_id?.trim();
  if (explicit && explicit.length >= 8 && explicit.length <= 255) return explicit;
  return createHash('sha256')
    .update(`${args.content_md}\n${args.title}\n${args.project_id ?? args.project_name ?? ''}`)
    .digest('hex');
}

function registerMcpTools(server: McpServer, credential: McpCredential, request: Request): void {
  server.registerTool(
    'search',
    {
      title: 'Search',
      description:
        'Hybrid search over the user\'s documents. Returns matching document chunks. Every hit carries the document id, its kind (text, table, code, heading, list, image) and, where the source has it, the page, so results can be cited and passed to get_document. Optional kinds filter restricts chunks to the given kinds; the API limit/match_count is applied before this filter.',
      inputSchema: mcpSchema(searchSchema),
    },
    async (raw: unknown) => {
      if (!hasScope(credential.scopes, 'search')) {
        return { content: [{ type: 'text' as const, text: 'Missing scope: search' }], isError: true };
      }
      const args = searchSchema.parse(raw ?? {});
      const unknownKinds = unknownChunkKinds(args.kinds);
      if (unknownKinds.length > 0) {
        return {
          content: [{
            type: 'text' as const,
            text: `Invalid kinds: ${unknownKinds.join(', ')}. Allowed kinds: ${CHUNK_KINDS.join(', ')}`,
          }],
          isError: true,
        };
      }
      const res = await callApi(request, credential, '/api/v1/search', {
        method: 'POST',
        body: JSON.stringify({
          query: args.query,
          project_ids: args.project_ids,
          limit: args.limit ?? 5,
          brain: args.brain ?? false,
        }),
      });
      if (res.status >= 400) {
        return {
          content: [{ type: 'text' as const, text: apiErrorText(res.status, res.body) }],
          isError: true,
        };
      }

      const rawDocs = (res.body?.data?.results ?? []) as SearchApiDocument[];
      const docs = filterDocsByKinds(rawDocs, args.kinds);
      const total = (res.body?.data?.total_unique_documents as number | undefined) ?? docs.length;
      let { text } = formatSearchResult(docs, total);
      if (args.kinds && args.kinds.length > 0) {
        text += `\n\nkinds filter: ${args.kinds.join(', ')} (match_count/limit applied before the filter)`;
      }
      return { content: [{ type: 'text' as const, text }] };
    }
  );

  server.registerTool(
    'list_projects',
    {
      title: 'List projects',
      description: 'List the user\'s projects with document counts.',
      inputSchema: mcpSchema(listProjectsSchema),
    },
    async (raw: unknown) => {
      if (!hasScope(credential.scopes, 'projects:read')) {
        return { content: [{ type: 'text' as const, text: 'Missing scope: projects:read' }], isError: true };
      }
      listProjectsSchema.parse(raw ?? {});
      const res = await callApi(request, credential, '/api/v1/projects');
      if (res.status >= 400) {
        return {
          content: [{ type: 'text' as const, text: apiErrorText(res.status, res.body) }],
          isError: true,
        };
      }

      const rows = (res.body?.data ?? []) as ProjectListRow[];
      const lines = rows.map((row) => `- **${row.name}** — ${row.document_count ?? 0} documents — \`${row.id}\``);
      const header = `total: ${rows.length} · shown: ${rows.length}`;
      const text = [header, ...lines].join('\n');
      return { content: [{ type: 'text' as const, text }] };
    }
  );

  server.registerTool(
    'list_documents',
    {
      title: 'List documents',
      description: 'List the documents of one project, newest first.',
      inputSchema: mcpSchema(listDocumentsSchema),
    },
    async (raw: unknown) => {
      if (!hasScope(credential.scopes, 'documents:read')) {
        return { content: [{ type: 'text' as const, text: 'Missing scope: documents:read' }], isError: true };
      }
      const args = listDocumentsSchema.parse(raw ?? {});
      const limit = args.limit ?? 25;
      const res = await callApi(
        request,
        credential,
        `/api/v1/projects/${encodeURIComponent(args.project_id)}/documents?limit=${limit}`
      );
      if (res.status >= 400) {
        return {
          content: [{ type: 'text' as const, text: apiErrorText(res.status, res.body) }],
          isError: true,
        };
      }

      const rows = (res.body?.data ?? []) as DocumentListRow[];
      const total = (res.body?.total as number | undefined) ?? rows.length;
      let truncated = total > rows.length;
      const lines = rows.map((row) => {
        const category = row.doc_category ? `, ${row.doc_category}` : '';
        const head = `- **${row.original_name}** (${row.status}${category}) — \`${row.id}\``;
        if (!row.document_summary) return head;
        const clipped = clip(row.document_summary, 300);
        if (clipped.truncated) truncated = true;
        return `${head}\n  ${clipped.text}`;
      });
      const header = `total: ${total} · shown: ${rows.length}${truncated ? ' · truncated' : ''}`;
      const text = [header, ...lines].join('\n');
      return { content: [{ type: 'text' as const, text }] };
    }
  );

  server.registerTool(
    'get_document',
    {
      title: 'Get document',
      description: 'Fetch the markdown text of one document.',
      inputSchema: mcpSchema(getDocumentSchema),
    },
    async (raw: unknown) => {
      if (!hasScope(credential.scopes, 'documents:read')) {
        return { content: [{ type: 'text' as const, text: 'Missing scope: documents:read' }], isError: true };
      }
      const args = getDocumentSchema.parse(raw ?? {});
      const maxChars = args.max_chars ?? 20000;
      const res = await callApi(
        request,
        credential,
        `/api/v1/documents/${encodeURIComponent(args.document_id)}/markdown`
      );
      if (res.status >= 400) {
        return {
          content: [{ type: 'text' as const, text: apiErrorText(res.status, res.body) }],
          isError: true,
        };
      }

      const filename = (res.body?.data?.filename as string | undefined) ?? args.document_id;
      const markdown = typeof res.body?.data?.markdown === 'string' ? res.body.data.markdown : '';
      const clipped = clip(markdown, maxChars);
      let text = `# ${filename}\n\n${clipped.text}`;
      if (clipped.truncated) {
        text += `\n\n… truncated to ${maxChars} of ${markdown.length} characters`;
      }
      return { content: [{ type: 'text' as const, text }] };
    }
  );

  server.registerTool(
    'add_markdown',
    {
      title: 'Add markdown',
      description:
        'Deliver a markdown document into the library. Returns the document id and processing status; vectors are produced asynchronously.',
      inputSchema: mcpSchema(addMarkdownSchema),
    },
    async (raw: unknown) => {
      if (!hasScope(credential.scopes, 'documents:write')) {
        return { content: [{ type: 'text' as const, text: 'Missing scope: documents:write' }], isError: true };
      }
      const args = addMarkdownSchema.parse(raw ?? {});

      const res = await callApi(
        request,
        credential,
        '/api/v1/documents',
        {
          method: 'POST',
          body: JSON.stringify({
            project_id: args.project_id,
            project_name: args.project_name,
            title: args.title,
            content_md: args.content_md,
            source_url: args.source_url,
            external_id: args.external_id,
          }),
        },
        { 'Idempotency-Key': idempotencyKeyFor(args) }
      );
      if (res.status >= 400) {
        return {
          content: [{ type: 'text' as const, text: apiErrorText(res.status, res.body) }],
          isError: true,
        };
      }

      const data = (res.body?.data ?? {}) as { id?: string; status?: string };
      const lines = [
        `document_id: ${data.id ?? 'unknown'}`,
        `status: ${data.status ?? 'unknown'}`,
        `idempotent: ${Boolean(res.body?.idempotent)}`,
      ];
      return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
    }
  );

  server.registerTool(
    'add_file',
    {
      title: 'Add file',
      description:
        'Upload a real file (an attachment: PDF, DOCX, XLSX, MD, CSV, ...) into the library, e.g. a report, a data export or a paper the user attaches in the chat. Send the bytes as base64 in content_base64; filename must carry the extension. ' +
        `LIMIT: 4 MB decoded per call (base64 is ~1.34x larger). Files above that are rejected by this tool. ` +
        `For anything larger, use the REST upload instead: POST ${MULTIPART_ENDPOINT} with multipart/form-data, field \`file\`, max 50 MB, same Bearer API key. ` +
        'Allowed extensions: ' +
        ALLOWED_UPLOAD_EXTENSIONS.join(', ') +
        '. Returns the document id, its project id and the status URL; text extraction and vectors run asynchronously, so the document is only searchable once its status is "completed". Requires scope documents:write.',
      inputSchema: mcpSchema(addFileSchema),
    },
    async (raw: unknown) => {
      if (!hasScope(credential.scopes, 'documents:write')) {
        return { content: [{ type: 'text' as const, text: 'Missing scope: documents:write' }], isError: true };
      }
      const args = addFileSchema.parse(raw ?? {});

      const hasId = Boolean(args.project_id);
      const hasName = Boolean(args.project_name);
      if (hasId === hasName) {
        return {
          content: [{ type: 'text' as const, text: 'Provide exactly one of project_id or project_name' }],
          isError: true,
        };
      }

      // Path traversal and odd names are the route's business too, but a clear
      // rejection here beats a raw 4xx from the internal call.
      const filename = args.filename.trim();
      if (!filename || /[\\/]/.test(filename) || !isAllowedUploadName(filename)) {
        return {
          content: [{
            type: 'text' as const,
            text: `Unsupported file name "${args.filename}". Allowed extensions: ${ALLOWED_UPLOAD_EXTENSIONS.join(', ')}`,
          }],
          isError: true,
        };
      }

      // Size gate BEFORE decoding: the decoded buffer never exists for a file
      // that is too large for this tool.
      const decodedSize = decodedBase64Size(args.content_base64);
      if (decodedSize > ADD_FILE_MAX_BYTES) {
        const mb = (decodedSize / (1024 * 1024)).toFixed(2);
        return {
          content: [{
            type: 'text' as const,
            text: `File too large: ${mb} MB decoded, this tool accepts at most 4 MB. ${LARGE_FILE_HINT}`,
          }],
          isError: true,
        };
      }
      if (decodedSize === 0) {
        return { content: [{ type: 'text' as const, text: 'content_base64 decodes to 0 bytes' }], isError: true };
      }

      const normalized = normalizeBase64(args.content_base64);
      if ('error' in normalized) {
        return { content: [{ type: 'text' as const, text: normalized.error }], isError: true };
      }

      if (args.project_id && credential.projectIds && credential.projectIds.length > 0 && !credential.projectIds.includes(args.project_id)) {
        return {
          content: [{ type: 'text' as const, text: 'API key is not allowed to write into this project' }],
          isError: true,
        };
      }

      const buffer = Buffer.from(normalized.value, 'base64');
      const extension = fileExtension(filename);
      const form = new FormData();
      form.append(
        ADD_FILE_FIELD,
        new Blob([buffer as unknown as BlobPart], { type: MIME_BY_EXTENSION[extension] ?? 'application/octet-stream' }),
        filename
      );
      // Exactly one of the two, checked above; the route re-checks and resolves
      // (find-or-create for a name, 404 for an unknown id).
      if (args.project_id) form.append('project_id', args.project_id);
      if (args.project_name) form.append('project_name', args.project_name);

      const headers: Record<string, string> = {};
      const idempotencyKey = args.idempotency_key?.trim();
      if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

      const res = await callApi(
        request,
        credential,
        '/api/v1/documents/file',
        { method: 'POST', body: form },
        headers
      );
      if (res.status >= 400) {
        return {
          content: [{ type: 'text' as const, text: apiErrorText(res.status, res.body) }],
          isError: true,
        };
      }

      const data = (res.body?.data ?? {}) as { id?: string; project_id?: string; status?: string };
      const documentId = data.id ?? 'unknown';
      const statusPath = res.location ?? (data.id ? `/api/v1/documents/${data.id}` : 'unknown');
      const lines = [
        `document_id: ${documentId}`,
        `project_id: ${data.project_id ?? 'unknown'}`,
        `status: ${data.status ?? 'processing'}`,
        `status_url: ${statusPath} (GET with the same Bearer key)`,
        `idempotent: ${Boolean(res.body?.idempotent)}`,
        'note: accepted — extraction and embeddings run asynchronously; the document becomes searchable once status is "completed".',
      ];
      return { content: [{ type: 'text' as const, text: lines.join('\n') }] };
    }
  );
}

async function handle(request: Request): Promise<Response> {
  const credential = await resolveCredential(request);
  if (credential instanceof Response) return credential;

  // Internal REST calls already passed through this handler; counting them
  // again would halve the effective budget of every MCP tool call. Only our
  // own token (`x-awrag-internal-call`) is skipped, never a client header.
  if (!isInternalCall(request)) {
    const gate = checkApiKeyRateLimit(credential.keyId ?? credential.userId);
    if (!gate.allowed) {
      const retryAfter = Math.max(1, Math.ceil(gate.retryAfterMs / 1000));
      return jsonResponse(
        429,
        {
          success: false,
          error: `Rate limit exceeded: max ${readApiRateLimit()} requests per minute per API key. Retry in ${retryAfter}s.`,
        },
        { 'Retry-After': String(retryAfter) }
      );
    }
  }

  const handler = createMcpHandler(
    (server) => registerMcpTools(server, credential, request),
    { serverInfo: SERVER_INFO }
  );
  return handler(request);
}

export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}
