import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { validateApiKey, unauthorizedResponse } from '@/lib/api-auth';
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
      return NextResponse.json({ error: 'No user ID from API key' });
    }

    // Create service role client
    const supabase = createSupabaseClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    // Simple query without joins
    const { data: projects, error } = await supabase
      .from('projects')
      .select('id, name, user_id, created_at')
      .eq('user_id', userId);

    if (error) {
      return NextResponse.json({
        success: false,
        error: error.message,
        details: error
      });
    }

    return NextResponse.json({
      success: true,
      userId,
      projects
    });

  } catch (error) {
    return NextResponse.json({
      success: false,
      error: String(error)
    });
  }
}