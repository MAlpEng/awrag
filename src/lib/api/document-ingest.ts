/**
 * Shared building blocks for the programmatic ingest routes
 * (`POST /api/v1/documents` and `POST /api/v1/documents/file`).
 *
 * Extracted from the Markdown route so project resolution, idempotency and
 * storage-name handling exist exactly once. The `db` parameter is the
 * service-role client cast to `any`, because `documents` and `api_idempotency`
 * carry columns this repo's hand-written Database types do not know about.
 */

export interface ResolvedProject {
  projectId: string;
}

export interface ProjectResolutionError {
  error: string;
  status: number;
}

export async function findOrCreateProject(
  db: any,
  userId: string,
  input: { projectId?: string; projectName?: string }
): Promise<ResolvedProject | ProjectResolutionError> {
  if (input.projectId) {
    const { data: project, error: projectError } = await db
      .from('projects')
      .select('id')
      .eq('id', input.projectId)
      .eq('user_id', userId)
      .single();

    if (projectError || !project) {
      return { error: 'Project not found', status: 404 };
    }
    return { projectId: project.id };
  }

  const name = input.projectName!;
  const { data: existingProject } = await db
    .from('projects')
    .select('id')
    .eq('name', name)
    .eq('user_id', userId)
    .maybeSingle();

  if (existingProject) {
    return { projectId: existingProject.id };
  }

  const { data: created, error: createError } = await db
    .from('projects')
    .insert({ name, description: 'Created by the document API', user_id: userId })
    .select('id')
    .single();

  if (createError || !created) {
    // A concurrent request may have won the unique constraint: read it back.
    if (createError?.code === '23505') {
      const { data: raced } = await db
        .from('projects')
        .select('id')
        .eq('name', name)
        .eq('user_id', userId)
        .single();

      if (raced) {
        return { projectId: raced.id };
      }
      return { error: 'Failed to resolve project', status: 500 };
    }
    console.error('Project lookup/create failed:', createError);
    return { error: 'Failed to create project', status: 500 };
  }

  return { projectId: created.id };
}

export const IDEMPOTENCY_KEY_MIN = 8;
export const IDEMPOTENCY_KEY_MAX = 255;

export function parseIdempotencyKey(raw: string | null): { key: string | null } | { error: string } {
  if (raw === null) return { key: null };
  const key = raw.trim();
  if (key.length < IDEMPOTENCY_KEY_MIN || key.length > IDEMPOTENCY_KEY_MAX) {
    return { error: `Idempotency-Key must be ${IDEMPOTENCY_KEY_MIN}-${IDEMPOTENCY_KEY_MAX} characters` };
  }
  return { key };
}

export async function readIdempotency(
  db: any,
  apiKeyId: string,
  key: string,
  route: string
): Promise<{ route: string; document_id: string | null } | null> {
  const { data } = await db
    .from('api_idempotency')
    .select('route, document_id')
    .eq('api_key_id', apiKeyId)
    .eq('idempotency_key', key)
    .eq('route', route)
    .maybeSingle();

  return (data as { route: string; document_id: string | null } | null) ?? null;
}

export async function writeIdempotency(
  db: any,
  input: { apiKeyId: string; key: string; route: string; documentId: string }
): Promise<void> {
  const { error } = await db.from('api_idempotency').insert({
    api_key_id: input.apiKeyId,
    idempotency_key: input.key,
    route: input.route,
    document_id: input.documentId,
  });

  // 23505 = a concurrent request with the same key won the race. It owns the
  // document; this request still answers with its own, so no rollback.
  if (error && error.code !== '23505') {
    console.error('Idempotency entry insert failed:', error);
  }
}

export function sanitizeStorageName(name: string): string {
  const sanitized = name.replace(/[^A-Za-z0-9._-]/g, '_');
  return sanitized.length > 0 ? sanitized : 'file';
}

export const ALLOWED_UPLOAD_EXTENSIONS = [
  'pdf',
  'docx',
  'doc',
  'txt',
  'md',
  'markdown',
  'xlsx',
  'xls',
  'csv',
] as const;

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return '';
  return name.slice(dot + 1).toLowerCase();
}

export function isAllowedUploadName(name: string): boolean {
  return (ALLOWED_UPLOAD_EXTENSIONS as readonly string[]).includes(fileExtension(name));
}

/**
 * `upload-processor.ts` only treats `md` as text; `.markdown` would fall into the
 * PDF branch. Map the extension (basename untouched) so the pipeline reads it as
 * Markdown. `original_name` keeps the real name.
 */
export function normalizeStorageName(sanitized: string): string {
  const dot = sanitized.lastIndexOf('.');
  if (dot < 0) return sanitized;
  if (sanitized.slice(dot + 1).toLowerCase() !== 'markdown') return sanitized;
  return `${sanitized.slice(0, dot)}.md`;
}

/** Idempotency entries are scoped per route, so a key may be reused elsewhere. */
export const IDEMPOTENCY_ROUTE_MD = 'POST /api/v1/documents';
export const IDEMPOTENCY_ROUTE_FILE = 'POST /api/v1/documents/file';
