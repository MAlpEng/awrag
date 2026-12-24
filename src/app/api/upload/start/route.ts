import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { processUpload } from '@/lib/services/upload-processor';

// Allow 5 minutes for background processing to complete
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  try {
    console.log('Upload start endpoint called');

    const supabase = await createClient();

    // Authenticate user (with timeout)
    let user;
    try {
      const { data: { user: authenticatedUser }, error: authError } = await Promise.race([
        supabase.auth.getUser(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Auth timeout')), 10000)
        )
      ]) as any;

      if (authError) {
        console.log('Authentication failed:', authError.message);
        return NextResponse.json(
          { success: false, error: 'Authentication failed. Please log in again.' },
          { status: 401 }
        );
      }

      if (!authenticatedUser) {
        console.log('No user session found');
        return NextResponse.json(
          { success: false, error: 'Authentication required. Please log in to upload documents.' },
          { status: 401 }
        );
      }

      user = authenticatedUser;
    } catch (authTimeoutError) {
      console.error('Auth timeout or error:', authTimeoutError);
      return NextResponse.json(
        { success: false, error: 'Authentication service temporarily unavailable. Please try again.' },
        { status: 503 }
      );
    }

    console.log('User authenticated:', user.id);

    // Parse request body
    const body = await request.json();
    const { storage_path, file_size, original_name, projectId, projectName } = body;

    if (!storage_path || !file_size || !original_name) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: storage_path, file_size, original_name' },
        { status: 400 }
      );
    }

    console.log('Processing upload from storage:', storage_path, file_size);

    // Check document limit (subscription-based)
    const { data: userSubscription } = await supabase
      .from('subscriptions')
      .select('plan:subscription_plans(limits)')
      .eq('user_id', user.id)
      .single();

    const { count: currentDocCount } = await supabase
      .from('documents')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);

    const docLimit = (userSubscription?.plan as any)?.limits?.documents || 50;

    if ((currentDocCount || 0) >= docLimit) {
      console.log(`Document limit reached: ${currentDocCount}/${docLimit}`);
      return NextResponse.json(
        {
          success: false,
          error: `Document limit reached (${docLimit} documents). Please delete some documents to upload new ones or upgrade your plan.`,
          currentCount: currentDocCount,
          limit: docLimit
        },
        { status: 403 }
      );
    }

    // Check for duplicates (by name + size)
    const { data: existingDoc } = await supabase
      .from('documents')
      .select('id, original_name, file_size')
      .eq('original_name', original_name)
      .eq('file_size', file_size)
      .eq('user_id', user.id)
      .single();

    if (existingDoc) {
      console.log('Document already exists:', existingDoc.id);
      return NextResponse.json({
        success: true,
        data: {
          documentId: existingDoc.id,
          status: 'completed',
          isDuplicate: true
        },
        message: 'Document already exists and has been processed'
      });
    }

    // Handle project creation/lookup
    let finalProjectId = projectId;

    if (!projectId && projectName) {
      console.log('Creating new project:', projectName);
      const { data: newProject, error: projectError } = await supabase
        .from('projects')
        .insert({
          name: projectName,
          description: 'Auto-created during file upload',
          user_id: user.id
        })
        .select()
        .single();

      if (projectError) {
        console.error('Project creation error:', projectError);
        return NextResponse.json(
          { success: false, error: 'Failed to create project' },
          { status: 500 }
        );
      }

      finalProjectId = newProject.id;
      console.log('Project created:', finalProjectId);
    }

    if (!finalProjectId) {
      console.log('No project specified, looking for user default project');
      const { data: defaultProject } = await supabase
        .from('projects')
        .select('id, name')
        .eq('name', 'Default Project')
        .eq('user_id', user.id)
        .single();

      if (defaultProject) {
        finalProjectId = defaultProject.id;
      } else {
        console.log('Creating default project for user');
        const { data: newDefaultProject, error: defaultProjectError } = await supabase
          .from('projects')
          .insert({
            name: 'Default Project',
            description: 'Default project for organizing documents',
            user_id: user.id
          })
          .select()
          .single();

        if (defaultProjectError) {
          // Unique constraint violation means another request just created it — fetch it
          if (defaultProjectError.code === '23505') {
            console.log('Default Project already exists (race condition), fetching existing');
            const { data: fallbackProject } = await supabase
              .from('projects')
              .select('id')
              .eq('name', 'Default Project')
              .eq('user_id', user.id)
              .single();

            if (fallbackProject) {
              finalProjectId = fallbackProject.id;
            } else {
              console.error('Default project vanished after constraint hit');
              return NextResponse.json(
                { success: false, error: 'Failed to resolve default project' },
                { status: 500 }
              );
            }
          } else {
            console.error('Default project creation error:', defaultProjectError);
            return NextResponse.json(
              { success: false, error: 'Failed to create default project' },
              { status: 500 }
            );
          }
        }

        if (!finalProjectId && newDefaultProject) {
          finalProjectId = newDefaultProject.id;
          console.log('Created default project:', finalProjectId);
        }
      }
    }

    // Create document record IMMEDIATELY (status: 'processing')
    const fileName = storage_path.split('/').pop() || original_name;

    const { data: document, error: docError } = await supabase
      .from('documents')
      .insert({
        filename: fileName,
        original_name: original_name,
        storage_path: storage_path,
        file_size: file_size,
        status: 'processing',
        project_id: finalProjectId,
        user_id: user.id
      })
      .select()
      .single();

    if (docError || !document) {
      console.error('Document insert error:', docError);
      return NextResponse.json(
        { success: false, error: 'Failed to store document record' },
        { status: 500 }
      );
    }

    console.log('Document record created:', document.id);

    // Start background processing (DON'T AWAIT - this is the key!)
    // Database documents.status is the single source of truth
    processUpload(user.id, document.id, storage_path, original_name, file_size)
      .catch(error => {
        console.error('Background upload processing failed:', error);
        // Error handling is done within processUpload (document status update)
      });

    // IMMEDIATE RESPONSE
    return NextResponse.json({
      success: true,
      data: {
        documentId: document.id,
        status: 'processing',
        message: 'Upload started successfully. Document is being processed in background.'
      }
    });

  } catch (error) {
    console.error('Upload start error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to start upload'
      },
      { status: 500 }
    );
  }
}
