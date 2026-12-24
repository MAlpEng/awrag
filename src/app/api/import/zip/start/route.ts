/**
 * ZIP Import Start Endpoint
 * Step 1: Creates import job and validates ZIP file
 * Kicks off background validation/counting process
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { processZipImport } from '@/lib/services/zip-import-processor';
import type { ZipImportRequest } from '@/types/import';

export const maxDuration = 60; // 1 minute for API timeout

/**
 * POST /api/import/zip/start
 * Creates a ZIP import job and starts background processing
 *
 * Request body:
 * - storage_path: Path to ZIP file in Supabase Storage
 * - file_size: File size in bytes
 * - projectId?: Existing project UUID (mutually exclusive with projectName)
 * - projectName?: New project name (mutually exclusive with projectId)
 */
export async function POST(request: NextRequest) {
  try {
    // ===================================================================
    // Step 1: Initialize Supabase client and authenticate user
    // ===================================================================
    const supabase = await createClient();

    let user;
    try {
      const { data: { user: authenticatedUser }, error: authError } = await Promise.race([
        supabase.auth.getUser(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Auth timeout')), 8000)
        )
      ]) as any;

      if (authError || !authenticatedUser) {
        return NextResponse.json(
          { success: false, error: 'Authentication required' },
          { status: 401 }
        );
      }

      user = authenticatedUser;
    } catch (authTimeoutError) {
      console.error('Auth timeout:', authTimeoutError);
      return NextResponse.json(
        { success: false, error: 'Authentication service temporarily unavailable' },
        { status: 503 }
      );
    }

    // ===================================================================
    // Step 2: Parse and validate request body
    // ===================================================================
    const body: ZipImportRequest = await request.json();
    const { storage_path, file_size, projectId, projectName } = body;

    // Validate required fields
    if (!storage_path || !file_size) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: storage_path and file_size' },
        { status: 400 }
      );
    }

    // Require either projectId OR projectName (mutually exclusive)
    if (!projectId && !projectName) {
      return NextResponse.json(
        { success: false, error: 'Either projectId or projectName is required' },
        { status: 400 }
      );
    }

    if (projectId && projectName) {
      return NextResponse.json(
        { success: false, error: 'Cannot specify both projectId and projectName' },
        { status: 400 }
      );
    }

    // Validate file size (max 2GB)
    const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024; // 2GB in bytes
    if (file_size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: `File size exceeds maximum limit of 2GB (${file_size} bytes provided)`
        },
        { status: 400 }
      );
    }

    // Validate ZIP extension
    if (!storage_path.toLowerCase().endsWith('.zip')) {
      return NextResponse.json(
        { success: false, error: 'File must be a ZIP archive (.zip extension)' },
        { status: 400 }
      );
    }

    console.log(`\n📦 ZIP import request received`);
    console.log(`   User: ${user.id}`);
    console.log(`   Storage path: ${storage_path}`);
    console.log(`   File size: ${file_size} bytes`);
    console.log(`   Project: ${projectId || `new project "${projectName}"`}`);

    // ===================================================================
    // Step 3: Verify ZIP file exists in storage
    // ===================================================================
    const pathParts = storage_path.split('/');
    const fileName = pathParts[pathParts.length - 1];
    const dirPath = pathParts.slice(0, -1).join('/');

    const { data: fileList, error: listError } = await supabase.storage
      .from('ragbox-docs')
      .list(dirPath, {
        search: fileName
      });

    if (listError || !fileList || fileList.length === 0) {
      return NextResponse.json(
        { success: false, error: 'ZIP file not found in storage' },
        { status: 404 }
      );
    }

    // Verify file ownership (storage path should start with user_id)
    if (!storage_path.startsWith(user.id)) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: ZIP file does not belong to this user' },
        { status: 403 }
      );
    }

    console.log('✅ ZIP file verified in storage');

    // ===================================================================
    // Step 4: Handle project creation or validation
    // ===================================================================
    let resolvedProjectId = projectId;

    if (projectName) {
      // Create new project with slug generation
      const projectSlug = projectName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

      const { data: newProject, error: projectError } = await supabase
        .from('projects')
        .insert({
          name: projectName,
          user_id: user.id
        })
        .select()
        .single();

      if (projectError || !newProject) {
        return NextResponse.json(
          { success: false, error: `Failed to create project: ${projectError?.message}` },
          { status: 500 }
        );
      }

      resolvedProjectId = newProject.id;
      console.log(`✅ New project created: ${projectName} (${resolvedProjectId})`);
    } else {
      // Verify user owns the existing project
      const { data: existingProject, error: projectError } = await supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)
        .eq('user_id', user.id)
        .single();

      if (projectError || !existingProject) {
        return NextResponse.json(
          { success: false, error: 'Project not found or access denied' },
          { status: 404 }
        );
      }

      console.log('✅ Project validated');
    }

    // ===================================================================
    // Step 5: Check document quota (subscription limits)
    // ===================================================================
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

    // Note: We can't accurately count PDFs in ZIP at this stage without extracting it
    // The ZIP processor will do accurate quota checking before creating documents
    // But we can at least check if they're already over their limit
    if ((currentDocCount || 0) >= docLimit) {
      console.log(`Document limit already exceeded: ${currentDocCount}/${docLimit} docs`);
      return NextResponse.json(
        {
          success: false,
          error: `Document limit already reached (${docLimit} documents). Please delete some documents to upload new ones or upgrade your plan.`,
          currentCount: currentDocCount,
          limit: docLimit
        },
        { status: 403 }
      );
    }

    // ===================================================================
    // Step 6: Create import job record
    // ===================================================================
    const { data: job, error: jobError } = await supabase
      .from('import_jobs')
      .insert({
        user_id: user.id,
        project_id: resolvedProjectId,
        source: 'generic_zip',
        status: 'pending',
        storage_path: storage_path,
        file_size: file_size
      })
      .select()
      .single();

    if (jobError || !job) {
      console.error('Failed to create import job:', jobError);
      return NextResponse.json(
        { success: false, error: `Failed to create import job: ${jobError?.message}` },
        { status: 500 }
      );
    }

    console.log(`✅ Import job created: ${job.id}`);

    // ===================================================================
    // Step 7: Start background processing (no await)
    // ===================================================================
    processZipImport(job.id, user.id, resolvedProjectId!, storage_path).catch(err => {
      console.error('ZIP import processing failed:', err);
    });

    console.log('✅ Background processing started');

    // ===================================================================
    // Step 8: Return immediate response
    // ===================================================================
    return NextResponse.json({
      success: true,
      data: {
        jobId: job.id,
        status: 'pending',
        message: 'ZIP import started. Processing in background.'
      }
    });

  } catch (error) {
    console.error('ZIP import start error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      },
      { status: 500 }
    );
  }
}
