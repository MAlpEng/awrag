/**
 * ZIP Import Status Endpoint
 * Returns current status of a ZIP import job
 * RLS ensures users can only query their own jobs
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { ImportProgress } from '@/types/import';

/**
 * GET /api/import/zip/status/{jobId}
 * Returns the current status and progress of an import job
 *
 * @param jobId - Import job UUID (from URL parameter)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { jobId: string } }
) {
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
    // Step 2: Extract jobId from URL parameters
    // ===================================================================
    const { jobId } = params;

    if (!jobId) {
      return NextResponse.json(
        { success: false, error: 'Job ID is required' },
        { status: 400 }
      );
    }

    // ===================================================================
    // Step 3: Query import job from database
    // RLS automatically filters by user_id
    // ===================================================================
    const { data: job, error: jobError } = await supabase
      .from('import_jobs')
      .select('*')
      .eq('id', jobId)
      .single();

    if (jobError || !job) {
      // RLS will prevent access to other users' jobs
      // Return 404 for both not found and unauthorized cases (security best practice)
      return NextResponse.json(
        { success: false, error: 'Import job not found' },
        { status: 404 }
      );
    }

    // ===================================================================
    // Step 4: Calculate progress percentage
    // ===================================================================
    const progress: ImportProgress = {
      total: job.total_files || 0,
      processed: job.processed_files || 0,
      successful: job.successful_files || 0,
      failed: job.failed_files || 0,
      percentage: job.total_files > 0
        ? Math.round((job.processed_files / job.total_files) * 100)
        : 0
    };

    // ===================================================================
    // Step 5: Return job status and progress
    // ===================================================================
    return NextResponse.json({
      success: true,
      data: {
        jobId: job.id,
        status: job.status,
        progress: progress,
        errors: job.errors || [],
        created_at: job.created_at,
        started_at: job.started_at,
        completed_at: job.completed_at
      }
    });

  } catch (error) {
    console.error('ZIP import status error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      },
      { status: 500 }
    );
  }
}
