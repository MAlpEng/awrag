import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

export interface OAuthTokenValidationResult {
  isValid: boolean;
  userId?: string;
  error?: string;
}

function createServiceRoleClient() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  }

  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
}

export async function validateOAuthToken(
  bearerToken: string
): Promise<OAuthTokenValidationResult> {
  try {
    if (!bearerToken || bearerToken.trim() === '') {
      return {
        isValid: false,
        error: 'Empty OAuth token'
      };
    }

    const supabase = createServiceRoleClient();

    const { data, error } = await supabase.rpc('validate_oauth_access_token', {
      p_token: bearerToken
    });

    if (error) {
      console.error('OAuth token validation error:', error);
      return {
        isValid: false,
        error: 'Failed to validate OAuth token'
      };
    }

    if (!data || data.length === 0) {
      return {
        isValid: false,
        error: 'Invalid or expired OAuth token'
      };
    }

    const tokenData = data[0];

    if (!tokenData.user_id) {
      return {
        isValid: false,
        error: 'Token validation succeeded but user_id not found'
      };
    }

    return {
      isValid: true,
      userId: tokenData.user_id
    };
  } catch (error) {
    console.error('OAuth token validation exception:', error);
    return {
      isValid: false,
      error: `OAuth token validation error: ${String(error)}`
    };
  }
}
