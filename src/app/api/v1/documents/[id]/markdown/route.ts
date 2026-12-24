import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { unauthorizedResponse, errorResponse } from '@/lib/api-auth';
import { validateApiKeyFromDb } from '@/lib/api-keys';
import { validateOAuthToken } from '@/lib/auth/validateOAuthToken';
import type { APIResponse } from '@/types';
import type { Database } from '@/lib/supabase/types';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!authHeader) {
      return unauthorizedResponse('Missing Authorization header', corsHeaders);
    }
    if (!authHeader.startsWith('Bearer ')) {
      return unauthorizedResponse('Invalid Authorization format. Use: Bearer <token>', corsHeaders);
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      return unauthorizedResponse('Empty Bearer token', corsHeaders);
    }

    let userId: string | undefined;
    const oauthResult = await validateOAuthToken(token);
    if (oauthResult.isValid) {
      userId = oauthResult.userId;
    } else {
      const apiKeyResult = await validateApiKeyFromDb(token);
      if (!apiKeyResult.isValid) {
        return unauthorizedResponse('Authentication failed. Invalid OAuth token or API key.', corsHeaders);
      }
      userId = apiKeyResult.userId;
    }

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

    const { id } = await params;

    const { data: document, error: docError } = await supabase
      .from('documents')
      .select('markdown_path, original_name, user_id')
      .eq('id', id)
      .single();

    if (docError || !document) {
      return errorResponse('Document not found', 404, undefined, corsHeaders);
    }

    if (document.user_id !== userId) {
      return errorResponse('Document not found', 404, undefined, corsHeaders);
    }

    if (!document.markdown_path) {
      return errorResponse('Markdown version not available for this document', 404, undefined, corsHeaders);
    }

    const { data: fileData, error: storageError } = await supabase
      .storage
      .from('ragbox-docs')
      .download(document.markdown_path);

    if (storageError || !fileData) {
      console.error('Storage download error:', storageError);
      return errorResponse('Failed to fetch markdown from storage', 500, undefined, corsHeaders);
    }

    const markdownContent = await fileData.text();

    const baseName = document.original_name.replace(/\.[^.]+$/, '');
    const filename = `${baseName}.md`;

    const response: APIResponse<{ markdown: string; filename: string }> = {
      success: true,
      data: {
        markdown: markdownContent,
        filename,
      },
    };

    return NextResponse.json(response, {
      status: 200,
      headers: {
        'Cache-Control': 'private, max-age=3600',
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error('Document markdown API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}
