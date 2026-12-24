import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { validateApiKey, unauthorizedResponse, errorResponse } from '@/lib/api-auth';
import type { Database } from '@/lib/supabase/types';

export async function GET(request: NextRequest) {
  try {
    // Validate API key
    const authResult = await validateApiKey(request);

    if (!authResult.isValid) {
      return unauthorizedResponse(authResult.error || 'Invalid API key');
    }

    const userId = authResult.userId;

    if (!userId) {
      return errorResponse('Unable to identify user from API key', 403);
    }

    // Initialize Supabase client with service role
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return errorResponse('Server configuration error', 500);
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

    // Simple fetch without any complexity
    const { data: projects, error } = await supabase
      .from('projects')
      .select('*')
      .eq('user_id', userId);

    if (error) {
      return NextResponse.json({
        success: false,
        error: 'Database error',
        details: error.message
      }, { status: 500 });
    }

    // Return simple response
    return NextResponse.json({
      success: true,
      data: projects || []
    });

  } catch (error) {
    console.error('API error:', error);
    return errorResponse(`Internal server error: ${String(error)}`, 500);
  }
}