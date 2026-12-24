import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

export type DocumentEventType =
  | 'document_deleted'
  | 'document_uploaded'
  | 'document_updated'
  | 'document_accessed';

interface AuditLogParams {
  eventType: DocumentEventType;
  userId?: string;
  documentId?: string;
  storagePath?: string;
  filename?: string;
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

export async function logDocumentEvent(params: AuditLogParams): Promise<void> {
  try {
    const supabase = createServiceRoleClient();

    const { error } = await supabase
      .from('document_operations_audit_logs')
      .insert({
        event_type: params.eventType,
        user_id: params.userId || null,
        document_id: params.documentId || null,
        storage_path: params.storagePath || null,
        filename: params.filename || null,
        ip_address: params.ipAddress || null,
        user_agent: params.userAgent || null,
        success: params.success,
        error_message: params.errorMessage || null,
      });

    if (error) {
      console.error('[Document Audit] Failed to log event:', error);
    }
  } catch (error) {
    console.error('[Document Audit] Unexpected error:', error);
  }
}

export function getClientInfo(request: Request): { ip: string | undefined; userAgent: string | undefined } {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || request.headers.get('x-real-ip')
    || 'unknown';

  const userAgent = request.headers.get('user-agent') || 'unknown';

  return { ip, userAgent };
}
