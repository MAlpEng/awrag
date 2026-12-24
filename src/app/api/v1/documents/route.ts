import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { authorize, authzFailureResponse, errorResponse } from '@/lib/api-auth';
import {
  IDEMPOTENCY_ROUTE_MD,
  findOrCreateProject,
  parseIdempotencyKey,
  readIdempotency,
  writeIdempotency,
} from '@/lib/api/document-ingest';
import { processUpload } from '@/lib/services/upload-processor';
import type { APIResponse } from '@/types';
import type { Database } from '@/lib/supabase/types';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
};

const BUCKET = 'ragbox-docs';

const bodySchema = z.object({
  project_id: z.string().uuid().optional(),
  project_name: z.string().min(1).max(100).optional(),
  title: z.string().min(1).max(300),
  content_md: z.string().min(1).max(2_000_000),
  source_url: z.string().max(2000).optional(),
  external_id: z.string().max(255).optional(),
});

export type IdempotencyDecision = 'proceed' | 'replay';

/**
 * Pure decision: write, or replay the document the key already produced.
 * A key without a stored document id is not a replay — the earlier attempt never
 * got as far as writing, so the caller may retry. An entry for another route is
 * ignored, because the primary key includes the route.
 */
export function decideIdempotency(
  idempotencyKey: string | null,
  existing: { route: string; document_id: string | null } | null,
  route: string
): IdempotencyDecision {
  if (!idempotencyKey) return 'proceed';
  if (existing && existing.route === route && existing.document_id) return 'replay';
  return 'proceed';
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

/**
 * POST /api/v1/documents
 * Deliver Markdown into the existing ingestion pipeline. Scope: documents:write.
 * 202 means "accepted": chunks and vectors are produced by the background pipeline
 * and the embedding workers, not by this response.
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
    // `documents` carries columns and `api_idempotency` rows this repo's hand-written
    // Database types do not know about; the same builder cast is used by
    // /api/v1/projects/[id]/documents.
    const db = supabase as any;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return errorResponse('Invalid JSON body', 400, undefined, corsHeaders);
    }

    const parsed = bodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return errorResponse(
        `Invalid body: ${parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`,
        400,
        undefined,
        corsHeaders
      );
    }

    const { project_id, project_name, title, content_md, source_url, external_id } = parsed.data;

    if ((project_id ? 1 : 0) + (project_name ? 1 : 0) !== 1) {
      return errorResponse(
        'Provide exactly one of project_id or project_name',
        400,
        undefined,
        corsHeaders
      );
    }

    const parsedKey = parseIdempotencyKey(request.headers.get('idempotency-key'));
    if ('error' in parsedKey) {
      return errorResponse(parsedKey.error, 400, undefined, corsHeaders);
    }
    const idempotencyKey = parsedKey.key;

    // ---------------------------------------------------------------- project
    const resolved = await findOrCreateProject(db, userId, { projectId: project_id, projectName: project_name });
    if ('error' in resolved) {
      return errorResponse(resolved.error, resolved.status, undefined, corsHeaders);
    }
    const finalProjectId = resolved.projectId;

    // Project allowlist of the key, when it has one.
    if (authz.projectIds && authz.projectIds.length > 0 && !authz.projectIds.includes(finalProjectId)) {
      return errorResponse('API key is not allowed to write into this project', 403, undefined, corsHeaders);
    }

    // ------------------------------------------------------------ idempotency
    // OAuth credentials carry no key id, so the replay map does not apply there.
    const useIdempotency = idempotencyKey !== null && Boolean(authz.keyId);

    if (useIdempotency && idempotencyKey !== null && authz.keyId) {
      const existingEntry = await readIdempotency(db, authz.keyId, idempotencyKey, IDEMPOTENCY_ROUTE_MD);

      const decision = decideIdempotency(idempotencyKey, existingEntry, IDEMPOTENCY_ROUTE_MD);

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

    // -------------------------------------------------------------- write path
    const documentId = crypto.randomUUID();
    const storagePath = `${userId}/${documentId}/content.md`;
    const safeTitle = title.replace(/[\\/]/g, '-');
    const fileName = `${safeTitle}.md`;
    const fileSize = Buffer.byteLength(content_md, 'utf8');

    const { error: docError } = await db.from('documents').insert({
      id: documentId,
      filename: fileName,
      original_name: fileName,
      storage_path: storagePath,
      file_size: fileSize,
      status: 'processing',
      project_id: finalProjectId,
      user_id: userId,
      origin: 'agent',
      via_api_key_id: authz.keyId ?? null,
      metadata: {
        source: 'documents_api',
        external_id: external_id ?? null,
        source_url: source_url ?? null,
      },
    });

    if (docError) {
      console.error('Document insert error:', docError);
      return errorResponse('Failed to store document record', 500, undefined, corsHeaders);
    }

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, Buffer.from(content_md, 'utf8'), {
        contentType: 'text/markdown',
        upsert: true,
      });

    if (uploadError) {
      console.error('Storage upload failed, removing document row:', uploadError);
      await db.from('documents').delete().eq('id', documentId);
      return errorResponse('Failed to store document content', 500, undefined, corsHeaders);
    }

    if (useIdempotency && idempotencyKey !== null && authz.keyId) {
      await writeIdempotency(db, {
        apiKeyId: authz.keyId,
        key: idempotencyKey,
        route: IDEMPOTENCY_ROUTE_MD,
        documentId,
      });
    }

    // Same order as /api/upload/start: the row and the object exist before the
    // pipeline runs, and the pipeline itself owns the rollback on failure.
    processUpload(userId, documentId, storagePath, fileName, fileSize, supabase).catch((error) => {
      console.error('Background document processing failed:', error);
    });

    const response: APIResponse<{ id: string; project_id: string; status: string }> = {
      success: true,
      data: { id: documentId, project_id: finalProjectId, status: 'processing' },
    };

    return NextResponse.json(response, {
      status: 202,
      headers: {
        'Location': `/api/v1/documents/${documentId}`,
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error('Documents API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}
