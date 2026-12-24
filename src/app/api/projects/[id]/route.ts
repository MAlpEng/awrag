import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { logDocumentEvent, getClientInfo } from '@/lib/documents/audit';
import { deleteStorageFolder } from '@/lib/storage/cleanup';
import type { Database } from '@/lib/supabase/types';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const { id } = await params;

    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name, user_id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      console.error('Project not found or access denied:', projectError);
      return NextResponse.json(
        { success: false, error: 'Project not found' },
        { status: 404 }
      );
    }

    const { data: documents, error: documentsError } = await supabase
      .from('documents')
      .select('id, storage_path, filename, original_name')
      .eq('project_id', id)
      .eq('user_id', user.id);

    if (documentsError) {
      console.error('Failed to fetch project documents:', documentsError);
      return NextResponse.json(
        { success: false, error: 'Failed to fetch project documents' },
        { status: 500 }
      );
    }

    const { ip, userAgent } = getClientInfo(request);

    // Delete all document chunks for the project in one batch
    const documentIds = (documents || []).map((d) => d.id);

    if (documentIds.length > 0) {
      const { error: chunksError } = await supabase
        .from('document_chunks')
        .delete()
        .in('document_id', documentIds);

      if (chunksError) {
        console.error('Failed to delete chunks:', chunksError);
        return NextResponse.json(
          { success: false, error: 'Failed to delete document chunks' },
          { status: 500 }
        );
      }
    }

    // Delete all document records
    if (documentIds.length > 0) {
      const { error: deleteError } = await supabase
        .from('documents')
        .delete()
        .in('id', documentIds);

      if (deleteError) {
        console.error('Failed to delete document records:', deleteError);
        return NextResponse.json(
          { success: false, error: 'Failed to delete document records' },
          { status: 500 }
        );
      }
    }

    // Delete the project record
    const { error: projectDeleteError } = await supabase
      .from('projects')
      .delete()
      .eq('id', id);

    if (projectDeleteError) {
      console.error('Failed to delete project record:', projectDeleteError);
      return NextResponse.json(
        { success: false, error: 'Failed to delete project record' },
        { status: 500 }
      );
    }

    // --- Storage cleanup (after DB is clean) ---
    // Collect unique project folder prefixes from document storage_paths
    // and delete those folders + the imports folder unconditionally
    const folderPrefixes = new Set<string>();
    for (const doc of documents || []) {
      if (doc.storage_path && doc.storage_path.includes('/')) {
        const parts = doc.storage_path.split('/');
        if (parts.length >= 3) {
          folderPrefixes.add(`${parts[0]}/${parts[1]}`);
        }
      }
    }

    // Always add the imports folder for this user
    folderPrefixes.add(`${user.id}/imports`);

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

    for (const prefix of Array.from(folderPrefixes)) {
      const result = await deleteStorageFolder(serviceRoleClient, 'ragbox-docs', prefix);
      if (result.errors.length > 0) {
        console.warn(`Storage cleanup warnings for "${prefix}":`, result.errors);
      }
    }

    // Audit log
    for (const doc of documents || []) {
      await logDocumentEvent({
        eventType: 'document_deleted',
        userId: user.id,
        documentId: doc.id,
        storagePath: doc.storage_path,
        filename: doc.original_name || doc.filename,
        ipAddress: ip,
        userAgent: userAgent,
        success: true
      });
    }

    console.log(
      `Successfully deleted project ${project.name} (${id}) with ${documents?.length || 0} documents`
    );

    return NextResponse.json({
      success: true,
      message: `Project "${project.name}" and all ${documents?.length || 0} documents deleted successfully`
    });

  } catch (error) {
    console.error('Project delete endpoint error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
