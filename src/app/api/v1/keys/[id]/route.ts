import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { deleteApiKey } from '@/lib/api-keys';
import { errorResponse } from '@/lib/api-auth';
import type { APIResponse } from '@/types';

interface RouteParams {
  params: {
    id: string;
  };
}

/**
 * DELETE /api/v1/keys/:id
 * Deletes a specific API key by ID
 * Requires: Supabase auth session
 * Verifies ownership via RLS
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const keyId = params.id;

    // Validate ID format (should be UUID)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(keyId)) {
      return errorResponse('Invalid key ID format', 400);
    }

    // Initialize Supabase client
    const supabase = await createClient();

    // Check user authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return errorResponse('Authentication required', 401);
    }

    // Delete the API key (RLS ensures ownership)
    const result = await deleteApiKey(keyId, user.id);

    if (!result.success) {
      return errorResponse(result.error || 'Failed to delete API key', 500);
    }

    const response: APIResponse = {
      success: true,
      message: 'API key deleted successfully'
    };

    return NextResponse.json(response, { status: 200 });

  } catch (error) {
    console.error('API key deletion error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500);
  }
}