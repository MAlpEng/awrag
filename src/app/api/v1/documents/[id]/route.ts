import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { authorize, authzFailureResponse, errorResponse } from '@/lib/api-auth';
import type { APIResponse } from '@/types';
import type { Database } from '@/lib/supabase/types';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

/**
 * GET /api/v1/documents/[id]
 * Status of one document of the authenticated user. Scope: documents:read.
 * `has_embedding` is the honest readiness signal: until the embedding workers have
 * written a vector, the document is not searchable.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authz = await authorize(request, 'documents:read');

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

    const supabase = createSupabaseClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );
    // `documents` carries columns this repo's hand-written Database types do not know
    // about; the same builder cast is used by /api/v1/projects/[id]/documents.
    const db = supabase as any;

    const { id } = await params;

    // Ownership in the query: a foreign document is indistinguishable from a missing one.
    const { data: document, error: docError } = await db
      .from('documents')
      .select('id, status, document_summary')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (docError || !document) {
      return errorResponse('Document not found', 404, undefined, corsHeaders);
    }

    const { count: chunkCount } = await db
      .from('document_chunks')
      .select('id', { count: 'exact', head: true })
      .eq('document_id', id);

    const { count: embeddedCount } = await db
      .from('document_chunks')
      .select('id', { count: 'exact', head: true })
      .eq('document_id', id)
      .not('embedding', 'is', null);

    const data = {
      id: document.id as string,
      status: document.status as string,
      chunk_count: chunkCount ?? 0,
      has_embedding: (embeddedCount ?? 0) > 0,
      document_summary: (document.document_summary as string | null) ?? null,
    };

    const response: APIResponse<typeof data> = { success: true, data };

    return NextResponse.json(response, { status: 200, headers: corsHeaders });
  } catch (error) {
    console.error('Document status API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}
