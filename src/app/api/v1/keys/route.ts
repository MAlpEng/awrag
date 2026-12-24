import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createApiKey, listApiKeys } from '@/lib/api-keys';
import { errorResponse } from '@/lib/api-auth';
import type { APIResponse } from '@/types';

/**
 * POST /api/v1/keys
 * Creates a new API key for the authenticated user
 * Requires: Supabase auth session (logged-in user)
 */
export async function POST(request: NextRequest) {
  try {
    // Initialize Supabase client
    const supabase = await createClient();

    // Check user authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('Authentication required', 401);
    }

    // Parse request body
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return errorResponse('Invalid JSON in request body', 400);
    }

    const { name } = body;

    // Validate name if provided
    if (name && typeof name !== 'string') {
      return errorResponse('Name must be a string', 400);
    }

    if (name && (name.trim().length < 1 || name.trim().length > 50)) {
      return errorResponse('Name must be between 1 and 50 characters', 400);
    }

    // Create new API key
    const result = await createApiKey(user.id, name?.trim());

    if (!result.success) {
      return errorResponse(result.error || 'Failed to create API key', 500);
    }

    // Return the plaintext key (only time it's shown)
    const response: APIResponse<{
      key: string;
      prefix: string;
      id: string;
      created_at: string;
    }> = {
      success: true,
      data: {
        key: result.key!,
        prefix: result.prefix!,
        id: result.id!,
        created_at: new Date().toISOString()
      },
      message: 'API key created successfully. Save this key - it will not be shown again!'
    };

    return NextResponse.json(response, { status: 201 });

  } catch (error) {
    console.error('API key creation error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500);
  }
}

/**
 * GET /api/v1/keys
 * Lists all API keys for the authenticated user
 * Requires: Supabase auth session
 * Returns: List of keys WITHOUT plaintext (only prefixes)
 */
export async function GET(request: NextRequest) {
  try {
    // Initialize Supabase client
    const supabase = await createClient();

    // Check user authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('Authentication required', 401);
    }

    // List user's API keys
    const result = await listApiKeys(user.id);

    if (!result.success) {
      return errorResponse(result.error || 'Failed to list API keys', 500);
    }

    // Format the response
    const response: APIResponse<Array<{
      id: string;
      name: string | null;
      prefix: string;
      created_at: string;
      last_used_at: string | null;
    }>> = {
      success: true,
      data: result.data.map(key => ({
        id: key.id,
        name: key.name,
        prefix: key.key_prefix + '****',  // Add asterisks for visual clarity
        created_at: key.created_at,
        last_used_at: key.last_used_at
      }))
    };

    return NextResponse.json(response, {
      status: 200,
      headers: {
        'X-Total-Count': String(result.data.length)
      }
    });

  } catch (error) {
    console.error('API key listing error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500);
  }
}