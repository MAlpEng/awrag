import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

export type OAuthEventType =
  | 'authorization_code_created'
  | 'token_issued'
  | 'token_refresh'
  | 'invalid_client'
  | 'invalid_grant';

interface AuditLogParams {
  eventType: OAuthEventType;
  clientId?: string;
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
  success: boolean;
  errorMessage?: string;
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

export async function logOAuthEvent(params: AuditLogParams): Promise<void> {
  try {
    const supabase = createServiceRoleClient();

    const { error } = await supabase
      .from('oauth_audit_logs')
      .insert({
        event_type: params.eventType,
        client_id: params.clientId || null,
        user_id: params.userId || null,
        ip_address: params.ipAddress || null,
        user_agent: params.userAgent || null,
        success: params.success,
        error_message: params.errorMessage || null,
      });

    if (error) {
      console.error('[OAuth Audit] Failed to log event:', error);
    }
  } catch (error) {
    console.error('[OAuth Audit] Unexpected error:', error);
  }
}

export function getClientInfo(request: Request): { ip: string | undefined; userAgent: string | undefined } {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || request.headers.get('x-real-ip')
    || 'unknown';

  const userAgent = request.headers.get('user-agent') || 'unknown';

  return { ip, userAgent };
}
