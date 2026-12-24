import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { authorize, authzFailureResponse, errorResponse } from '@/lib/api-auth';
import type { APIResponse } from '@/types';
import type { Database } from '@/lib/supabase/types';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

interface ProjectDocumentRow {
  id: string;
  original_name: string;
  file_size: number | null;
  status: string;
  doc_category: string | null;
  document_summary: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

const SUMMARY_MAX_CHARS = 500;

function truncateSummary(summary: string | null): string | null {
  if (summary === null) return null;
  return summary.length > SUMMARY_MAX_CHARS
    ? `${summary.slice(0, SUMMARY_MAX_CHARS)}…`
    : summary;
}

/**
 * OPTIONS /api/v1/projects/[id]/documents
 * Handle CORS preflight requests
 */
export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  });
}

/**
 * GET /api/v1/projects/[id]/documents
 * Lists the documents of one project owned by the authenticated user
 * Requires: Bearer token in Authorization header (scope documents:read)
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

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return errorResponse('Server configuration error', 500, undefined, corsHeaders);
    }

    const supabase = createSupabaseClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    const { id } = await params;

    const raw = Number(new URL(request.url).searchParams.get('limit'));
    const limit = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 200) : 50;

    // Ownership check first, so a foreign project is indistinguishable from a missing one
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id')
      .eq('id', id)
      .eq('user_id', authz.userId!)
      .single();

    if (projectError || !project) {
      return errorResponse('Project not found', 404, undefined, corsHeaders);
    }

    const { data, error, count } = await (supabase.from('documents') as any)
      .select('id, original_name, file_size, status, doc_category, document_summary, metadata, created_at', { count: 'exact' })
      .eq('project_id', id)
      .eq('user_id', authz.userId!)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Database error:', error);
      return errorResponse('Failed to fetch documents', 500, undefined, corsHeaders);
    }

    const rows: ProjectDocumentRow[] = ((data ?? []) as ProjectDocumentRow[]).map((doc) => ({
      ...doc,
      document_summary: truncateSummary(doc.document_summary),
    }));

    const response: APIResponse<ProjectDocumentRow[]> & { total: number } = {
      success: true,
      data: rows,
      total: count ?? rows.length
    };

    return NextResponse.json(response, {
      status: 200,
      headers: corsHeaders
    });

  } catch (error) {
    console.error('API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}
