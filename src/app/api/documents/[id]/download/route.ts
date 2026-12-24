import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Initialize Supabase client
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Verify user owns the document
    const { data: document, error: docError } = await supabase
      .from('documents')
      .select('storage_path, original_name, file_size')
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

    // Download file using RLS-protected storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('ragbox-docs')
      .download(document.storage_path);

    if (downloadError) {
      console.error('Storage download error:', downloadError);
      return NextResponse.json(
        { success: false, error: 'Access denied to file' },
        { status: 403 }
      );
    }

    // Convert Blob to ArrayBuffer for Response
    const arrayBuffer = await fileData.arrayBuffer();

    // Return file with proper headers
    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': document.file_size.toString(),
        'Content-Disposition': `attachment; filename="${document.original_name}"`,
        'Cache-Control': 'private, max-age=3600'
      }
    });

  } catch (error) {
    console.error('Download endpoint error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// View endpoint - opens PDF in browser instead of downloading
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Initialize Supabase client
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Verify user owns the document
    const { data: document, error: docError } = await supabase
      .from('documents')
      .select('storage_path, original_name, file_size')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (docError || !document) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // Generate a signed URL for temporary access (1 hour)
    const { data: signedUrl, error: urlError } = await supabase.storage
      .from('ragbox-docs')
      .createSignedUrl(document.storage_path, 3600);

    if (urlError || !signedUrl) {
      console.error('Signed URL generation error:', urlError);
      return NextResponse.json(
        { success: false, error: 'Failed to generate access URL' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        url: signedUrl.signedUrl,
        filename: document.original_name,
        expires_in: 3600
      }
    });

  } catch (error) {
    console.error('View endpoint error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}