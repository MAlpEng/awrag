import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getProgress, cleanupOldImports } from '@/lib/utils/import-progress';

export async function GET(
  request: NextRequest,
  { params }: { params: { importId: string } }
) {
  try {
    // Initialize Supabase client
    const supabase = await createClient();

    // Check user authentication with timeout handling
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

    const { importId } = params;

    if (!importId) {
      return NextResponse.json(
        { success: false, error: 'Import ID is required' },
        { status: 400 }
      );
    }

    // Clean up old imports periodically
    cleanupOldImports();

    // Get import progress
    const progress = getProgress(importId);

    if (!progress) {
      return NextResponse.json(
        { success: false, error: 'Import not found or expired' },
        { status: 404 }
      );
    }

    // Verify the import belongs to the current user
    if (progress.userId !== user.id) {
      return NextResponse.json(
        { success: false, error: 'Import not found' },
        { status: 404 }
      );
    }

    // Calculate progress percentage
    const progressPercentage = progress.totalItems > 0
      ? Math.round((progress.processedItems / progress.totalItems) * 100)
      : 0;

    // Calculate estimated time remaining (rough estimate)
    let estimatedTimeRemainingSeconds: number | null = null;
    if (progress.status === 'running' && progress.processedItems > 0) {
      const elapsed = Date.now() - progress.startedAt.getTime();
      const itemsPerSecond = progress.processedItems / (elapsed / 1000);
      const remainingItems = progress.totalItems - progress.processedItems;
      estimatedTimeRemainingSeconds = Math.round(remainingItems / itemsPerSecond);
    }

    const response = {
      success: true,
      data: {
        id: progress.id,
        status: progress.status,
        totalItems: progress.totalItems,
        processedItems: progress.processedItems,
        currentCollection: progress.currentCollection,
        errors: progress.errors,
        progressPercentage,
        startedAt: progress.startedAt.toISOString(),
        completedAt: progress.completedAt?.toISOString() || null,
        estimatedTimeRemainingSeconds
      }
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Progress tracking error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get import progress'
      },
      { status: 500 }
    );
  }
}