import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { authorize, authzFailureResponse, errorResponse } from '@/lib/api-auth';
import { processUpload } from '@/lib/services/upload-processor';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  IDEMPOTENCY_ROUTE_FILE,
  findOrCreateProject,
  isAllowedUploadName,
  normalizeStorageName,
  parseIdempotencyKey,
  readIdempotency,
  sanitizeStorageName,
  writeIdempotency,
} from '@/lib/api/document-ingest';
import { decideIdempotency } from '../route';
import type { APIResponse } from '@/types';
import type { Database } from '@/lib/supabase/types';

export const maxDuration = 300;

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
};

const BUCKET = 'ragbox-docs';

function formString(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

/**
 * POST /api/v1/documents/file
 * Deliver a file (multipart/form-data, field `file`) into the existing ingestion
 * pipeline. Scope: documents:write. Same pipeline, idempotency and status
 * resource as the Markdown route; `202` means "accepted", not "searchable".
 */
export async function POST(request: NextRequest) {
  try {
    const authz = await authorize(request, 'documents:write');

    if (!authz.isValid) {
      return authzFailureResponse(authz, corsHeaders);
    }

    const userId = authz.userId;
    if (!userId) {
      return errorResponse('Unable to identify user', 403, undefined, corsHeaders);
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return errorResponse('Server configuration error', 500, undefined, corsHeaders);
    }

    // The write path has no session cookies; it runs on the service role.
    const supabase = createSupabaseClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );
    const db = supabase as any;

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return errorResponse('Invalid multipart/form-data body', 400, undefined, corsHeaders);
    }

    const file = form.get('file');
    if (!file || typeof file === 'string' || typeof (file as Blob).arrayBuffer !== 'function') {
      return errorResponse('Missing file field', 400, undefined, corsHeaders);
    }
    const upload = file as Blob & { name?: string };

    const originalName = upload.name ?? 'upload';
    if (!isAllowedUploadName(originalName)) {
      return errorResponse(
        `Unsupported file type. Allowed: ${ALLOWED_UPLOAD_EXTENSIONS.join(', ')}`,
        415,
        undefined,
        corsHeaders
      );
    }

    const maxMb = Number(process.env.MAX_AGENT_UPLOAD_MB) || 50;
    const maxBytes = maxMb * 1024 * 1024;
    if (upload.size === 0) {
      return errorResponse('File is empty', 400, undefined, corsHeaders);
    }
    if (upload.size > maxBytes) {
      return errorResponse(`File too large (max ${maxMb} MB)`, 413, undefined, corsHeaders);
    }

    const projectId = formString(form, 'project_id');
    const projectName = formString(form, 'project_name');
    if ((projectId ? 1 : 0) + (projectName ? 1 : 0) !== 1) {
      return errorResponse(
        'Provide exactly one of project_id or project_name',
        400,
        undefined,
        corsHeaders
      );
    }

    const title =
      formString(form, 'title') ?? (originalName.replace(/\.[^/.]+$/, '') || originalName);
    const sourceUrl = formString(form, 'source_url');
    const externalId = formString(form, 'external_id');

    // ------------------------------------------------------------ idempotency
    // Replay is checked before any project resolution, so a replay creates nothing.
    const parsedKey = parseIdempotencyKey(request.headers.get('idempotency-key'));
    if ('error' in parsedKey) {
      return errorResponse(parsedKey.error, 400, undefined, corsHeaders);
    }
    const idempotencyKey = parsedKey.key;

    // OAuth credentials carry no key id, so the replay map does not apply there.
    const useIdempotency = idempotencyKey !== null && Boolean(authz.keyId);

    if (useIdempotency && idempotencyKey !== null && authz.keyId) {
      const existingEntry = await readIdempotency(db, authz.keyId, idempotencyKey, IDEMPOTENCY_ROUTE_FILE);
      const decision = decideIdempotency(idempotencyKey, existingEntry, IDEMPOTENCY_ROUTE_FILE);

      if (decision === 'replay' && existingEntry?.document_id) {
        const { data: replayed } = await db
          .from('documents')
          .select('id, project_id, status')
          .eq('id', existingEntry.document_id)
          .eq('user_id', userId)
          .maybeSingle();

        if (replayed) {
          return NextResponse.json(
            {
              success: true,
              data: { id: replayed.id, project_id: replayed.project_id, status: replayed.status },
              idempotent: true,
            },
            {
              status: 200,
              headers: {
                'Location': `/api/v1/documents/${replayed.id}`,
                'Idempotency-Replayed': 'true',
                ...corsHeaders,
              },
            }
          );
        }
      }
    }

    // ---------------------------------------------------------------- project
    const resolved = await findOrCreateProject(db, userId, { projectId, projectName });
    if ('error' in resolved) {
      return errorResponse(resolved.error, resolved.status, undefined, corsHeaders);
    }
    const finalProjectId = resolved.projectId;

    // Project allowlist of the key, when it has one.
    if (authz.projectIds && authz.projectIds.length > 0 && !authz.projectIds.includes(finalProjectId)) {
      return errorResponse('API key is not allowed to write into this project', 403, undefined, corsHeaders);
    }

    // -------------------------------------------------------------- write path
    const documentId = crypto.randomUUID();
    const storageName = normalizeStorageName(sanitizeStorageName(originalName));
    const storagePath = `${userId}/${documentId}/${storageName}`;
    const fileName = storageName;

    const { error: docError } = await db.from('documents').insert({
      id: documentId,
      filename: fileName,
      original_name: originalName,
      storage_path: storagePath,
      file_size: upload.size,
      status: 'processing',
      project_id: finalProjectId,
      user_id: userId,
      origin: 'agent',
      via_api_key_id: authz.keyId ?? null,
      metadata: {
        source: 'documents_api',
        upload: 'file',
        title,
        external_id: externalId ?? null,
        source_url: sourceUrl ?? null,
      },
    });

    if (docError) {
      console.error('Document insert error:', docError);
      return errorResponse('Failed to store document record', 500, undefined, corsHeaders);
    }

    const buffer = Buffer.from(await upload.arrayBuffer());
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, buffer, {
        contentType: upload.type || 'application/octet-stream',
        upsert: true,
      });

    if (uploadError) {
      console.error('Storage upload failed, removing document row:', uploadError);
      await db.from('documents').delete().eq('id', documentId);
      return errorResponse('Failed to store document file', 500, undefined, corsHeaders);
    }

    if (useIdempotency && idempotencyKey !== null && authz.keyId) {
      await writeIdempotency(db, {
        apiKeyId: authz.keyId,
        key: idempotencyKey,
        route: IDEMPOTENCY_ROUTE_FILE,
        documentId,
      });
    }

    // Same order as /api/upload/start: the row and the object exist before the
    // pipeline runs, and the pipeline itself owns the rollback on failure.
    processUpload(userId, documentId, storagePath, originalName, upload.size, supabase).catch((error) => {
      console.error('Background document processing failed:', error);
    });

    const response: APIResponse<{ id: string; project_id: string; status: string; original_name: string }> = {
      success: true,
      data: { id: documentId, project_id: finalProjectId, status: 'processing', original_name: originalName },
    };

    return NextResponse.json(response, {
      status: 202,
      headers: {
        'Location': `/api/v1/documents/${documentId}`,
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error('Documents file API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}
