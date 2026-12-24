import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  getZoteroLibraryStats,
  validateZoteroCredentials
} from '@/lib/utils/zotero-client';

export async function GET(request: NextRequest) {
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

    // Extract query parameters
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const apiKey = searchParams.get('apiKey');

    if (!userId || !apiKey) {
      return NextResponse.json(
        { success: false, error: 'Both userId and apiKey are required' },
        { status: 400 }
      );
    }

    console.log(`Previewing Zotero library for user: ${userId}`);

    // Validate credentials first
    const credentialValidation = await validateZoteroCredentials(userId, apiKey);
    if (!credentialValidation.valid) {
      console.error('Invalid Zotero credentials:', credentialValidation.error);
      return NextResponse.json(
        {
          success: false,
          error: credentialValidation.error || 'Invalid Zotero credentials'
        },
        { status: 400 }
      );
    }

    console.log('Zotero credentials validated successfully');

    // Use the validated user ID (from API response) if available, fallback to provided userId
    const validatedUserId = credentialValidation.actualUserId || userId;

    // Get library statistics using the validated user ID
    const libraryStats = await getZoteroLibraryStats(validatedUserId, apiKey);

    console.log('Zotero library stats:', {
      collections: libraryStats.collections.length,
      totalItems: libraryStats.totalItems,
      estimatedCost: libraryStats.estimatedCost
    });

    console.log('Collections being sent to frontend:',
      libraryStats.collections.map(c => ({
        key: c.key,
        name: c.data.name,
        itemCount: c.itemCount
      }))
    );

    const response = {
      success: true,
      data: {
        collections: libraryStats.collections, // Already includes accurate itemCount
        totalItems: libraryStats.totalItems,
        estimatedCost: libraryStats.estimatedCost
      }
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Zotero preview error:', error);

    // Handle specific Zotero API errors
    if (error instanceof Error) {
      if (error.message.includes('Failed to fetch collections: 403')) {
        return NextResponse.json(
          { success: false, error: 'Invalid API key or insufficient permissions' },
          { status: 400 }
        );
      }

      if (error.message.includes('Failed to fetch collections: 404')) {
        return NextResponse.json(
          { success: false, error: 'Zotero user not found' },
          { status: 400 }
        );
      }

      if (error.message.includes('Failed to fetch')) {
        return NextResponse.json(
          { success: false, error: 'Unable to connect to Zotero API. Please check your internet connection.' },
          { status: 503 }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to preview Zotero library'
      },
      { status: 500 }
    );
  }
}