import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { unauthorizedResponse, errorResponse } from '@/lib/api-auth';
import { validateApiKeyFromDb } from '@/lib/api-keys';
import { validateOAuthToken } from '@/lib/auth/validateOAuthToken';
import type { APIResponse, Project } from '@/types';
import type { Database } from '@/lib/supabase/types';

const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://app.laiers.ai',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

/**
 * OPTIONS /api/v1/projects
 * Handle CORS preflight requests
 */
export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  });
}

/**
 * GET /api/v1/projects
 * Returns the authenticated user's projects
 * Requires: Bearer token in Authorization header
 */
export async function GET(request: NextRequest) {
  try {
    // Validate authentication (OAuth token or API key)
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
      return errorResponse('Unable to identify user from API key', 403, undefined, corsHeaders);
    }

    // Initialize Supabase client with service role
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

    // Check for default project
    const { data: defaultProject } = await supabase
      .from('projects')
      .select('id')
      .eq('name', 'Default Project')
      .eq('user_id', userId)
      .single();

    if (!defaultProject) {
      const { error: createError } = await supabase
        .from('projects')
        .insert({
          name: 'Default Project',
          description: 'Default project for organizing documents',
          user_id: userId
        });

      if (createError && createError.code !== '23505') {
        console.error('Failed to create default project:', createError);
      }
    }

    // Fetch user's projects
    const { data: projects, error } = await supabase
      .from('projects')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return errorResponse('Failed to fetch projects', 500, undefined, corsHeaders);
    }

    // Fetch document counts for each project
    const projectsWithStats = await Promise.all(
      (projects || []).map(async (project) => {
        const { data: documents } = await supabase
          .from('documents')
          .select('id, file_size')
          .eq('project_id', project.id);

        return {
          id: project.id,
          name: project.name,
          description: project.description,
          created_at: project.created_at,
          updated_at: project.updated_at,
          is_public: project.is_public || false,
          settings: project.settings || {},
          document_count: documents?.length || 0,
          total_size: documents?.reduce((sum, doc) => sum + (doc.file_size || 0), 0) || 0
        };
      })
    );

    const response: APIResponse<Partial<Project>[]> = {
      success: true,
      data: projectsWithStats
    };

    return NextResponse.json(response, {
      status: 200,
      headers: {
        'X-Total-Count': String(projectsWithStats.length),
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        ...corsHeaders
      }
    });

  } catch (error) {
    console.error('API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}

/**
 * POST /api/v1/projects
 * Creates a new project for the authenticated user
 * Requires: Bearer token in Authorization header
 */
export async function POST(request: NextRequest) {
  try {
    // Validate authentication (OAuth token or API key)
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

    // Parse request body
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return errorResponse('Invalid JSON in request body', 400, undefined, corsHeaders);
    }

    const { name, description, is_public = false, settings } = body;

    // Validate required fields
    if (!name || typeof name !== 'string') {
      return errorResponse('Project name is required', 400, undefined, corsHeaders);
    }

    if (name.trim().length < 1 || name.trim().length > 100) {
      return errorResponse('Project name must be between 1 and 100 characters', 400, undefined, corsHeaders);
    }

    if (!userId) {
      return errorResponse('Unable to identify user from credentials', 403, undefined, corsHeaders);
    }

    // Initialize Supabase client with service role for API key authenticated requests
    // This bypasses RLS and allows querying data for the API key user
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error('SUPABASE_SERVICE_ROLE_KEY is not configured');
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

    // Create new project for authenticated user
    const { data: project, error } = await supabase
      .from('projects')
      .insert({
        name: name.trim(),
        description: description?.trim() || null,
        user_id: userId,
        is_public: Boolean(is_public),
        settings: settings || {}
      })
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);

      // Check for unique constraint violation
      if (error.code === '23505') {
        return errorResponse('A project with this name already exists', 409, undefined, corsHeaders);
      }

      return errorResponse('Failed to create project', 500, undefined, corsHeaders);
    }

    const projectResponse: Partial<Project> = {
      ...project,
      document_count: 0,
      total_size: 0
    };

    const response: APIResponse<Partial<Project>> = {
      success: true,
      data: projectResponse,
      message: 'Project created successfully'
    };

    return NextResponse.json(response, {
      status: 201,
      headers: {
        'Location': `/api/v1/projects/${project.id}`,
        ...corsHeaders
      }
    });

  } catch (error) {
    console.error('API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500, undefined, corsHeaders);
  }
}