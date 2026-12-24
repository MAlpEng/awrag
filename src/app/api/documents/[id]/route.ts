import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { logDocumentEvent, getClientInfo } from '@/lib/documents/audit';
import type { Database } from '@/lib/supabase/types';

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { data: document, error: docError } = await supabase
      .from('documents')
      .select('id, storage_path, markdown_path, user_id, filename, original_name, project_id')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (docError || !document) {
      console.error('Document not found or access denied:', docError);
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // Delete document chunks
    const { error: chunksError } = await supabase
      .from('document_chunks')
      .delete()
      .eq('document_id', params.id);

    if (chunksError) {
      console.error('Failed to delete chunks:', chunksError);

      const { ip, userAgent } = getClientInfo(request);
      await logDocumentEvent({
        eventType: 'document_deleted',
        userId: user.id,
        documentId: params.id,
        storagePath: document.storage_path,
        filename: document.original_name || document.filename,
        ipAddress: ip,
        userAgent: userAgent,
        success: false,
        errorMessage: chunksError.message || 'Failed to delete document chunks'
      });

      return NextResponse.json(
        { success: false, error: 'Failed to delete document chunks' },
        { status: 500 }
      );
    }

    // Delete document record first
    const { error: deleteError } = await supabase
      .from('documents')
      .delete()
      .eq('id', params.id);

    if (deleteError) {
      console.error('Failed to delete document record:', deleteError);

      const { ip, userAgent } = getClientInfo(request);
      await logDocumentEvent({
        eventType: 'document_deleted',
        userId: user.id,
        documentId: params.id,
        storagePath: document.storage_path,
        filename: document.original_name || document.filename,
        ipAddress: ip,
        userAgent: userAgent,
        success: false,
        errorMessage: deleteError.message || 'Failed to delete document record'
      });

      return NextResponse.json(
        { success: false, error: 'Failed to delete document record' },
        { status: 500 }
      );
    }

    // Delete storage files using known paths (no listing needed)
    const serviceRoleClient = createSupabaseClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    const pathsToDelete: string[] = [];
    if (document.storage_path) {
      pathsToDelete.push(document.storage_path);
    }
    if (document.markdown_path && document.markdown_path !== document.storage_path) {
      pathsToDelete.push(document.markdown_path);
    }

    if (pathsToDelete.length > 0) {
      const { error: storageError } = await serviceRoleClient.storage
        .from('ragbox-docs')
        .remove(pathsToDelete);

      if (storageError) {
        console.warn('Failed to delete storage files (DB record already deleted):', storageError);
      }
    }

    const { ip, userAgent } = getClientInfo(request);
    await logDocumentEvent({
      eventType: 'document_deleted',
      userId: user.id,
      documentId: params.id,
      storagePath: document.storage_path,
      filename: document.original_name || document.filename,
      ipAddress: ip,
      userAgent: userAgent,
      success: true
    });

    return NextResponse.json({
      success: true,
      message: 'Document deleted successfully'
    });

  } catch (error) {
    console.error('Delete endpoint error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
