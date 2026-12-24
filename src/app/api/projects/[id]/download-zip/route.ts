import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// Note: JSZip must be installed via npm install jszip
let JSZip: any;
try {
  JSZip = require('jszip');
} catch (error) {
  console.error('JSZip not installed. Run: npm install jszip');
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Check if JSZip is available
    if (!JSZip) {
      return NextResponse.json(
        {
          success: false,
          error: 'ZIP functionality not available. Please install jszip package.'
        },
        { status: 500 }
      );
    }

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

    // Parse request body
    const body = await request.json();
    const { documentIds } = body;

    // Verify user owns the project
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, name')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      console.error('Project not found or access denied:', projectError);
      return NextResponse.json(
        { success: false, error: 'Project not found' },
        { status: 404 }
      );
    }

    // Build query for documents
    let documentsQuery = supabase
      .from('documents')
      .select('id, original_name, storage_path, file_size')
      .eq('project_id', params.id)
      .eq('user_id', user.id);

    // If specific documentIds provided, filter by them
    if (documentIds && Array.isArray(documentIds) && documentIds.length > 0) {
      documentsQuery = documentsQuery.in('id', documentIds);
    }

    // Fetch documents
    const { data: documents, error: documentsError } = await documentsQuery;

    if (documentsError) {
      console.error('Error fetching documents:', documentsError);
      return NextResponse.json(
        { success: false, error: 'Failed to fetch documents' },
        { status: 500 }
      );
    }

    if (!documents || documents.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No documents found to download' },
        { status: 404 }
      );
    }

    console.log(`Creating ZIP with ${documents.length} files for project ${project.name}`);

    // Create ZIP file
    const zip = new JSZip();

    // Download each file and add to ZIP
    const downloadPromises = documents.map(async (doc) => {
      try {
        // Download file from storage using RLS-protected endpoint
        const { data: fileData, error: downloadError } = await supabase.storage
          .from('ragbox-docs')
          .download(doc.storage_path);

        if (downloadError) {
          console.error(`Failed to download ${doc.original_name}:`, downloadError);
          return null;
        }

        if (fileData) {
          // Convert Blob to ArrayBuffer
          const arrayBuffer = await fileData.arrayBuffer();

          // Add file to ZIP with original name
          zip.file(doc.original_name, arrayBuffer);
          console.log(`Added ${doc.original_name} to ZIP`);
          return doc.original_name;
        }
        return null;
      } catch (error) {
        console.error(`Error processing ${doc.original_name}:`, error);
        return null;
      }
    });

    // Wait for all downloads to complete
    const results = await Promise.all(downloadPromises);
    const successfulFiles = results.filter(r => r !== null);

    if (successfulFiles.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Failed to download any files' },
        { status: 500 }
      );
    }

    console.log(`Successfully added ${successfulFiles.length}/${documents.length} files to ZIP`);

    // Generate ZIP file
    const zipBlob = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });

    // Create proper filename
    const timestamp = new Date().toISOString().split('T')[0];
    const zipFilename = documentIds && documentIds.length > 0
      ? `${project.name}-selected-${timestamp}.zip`
      : `${project.name}-${timestamp}.zip`;

    // Return ZIP file as response
    return new NextResponse(zipBlob, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${zipFilename}"`,
        'Content-Length': zipBlob.length.toString(),
        'Cache-Control': 'no-cache'
      }
    });

  } catch (error) {
    console.error('ZIP download error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to create ZIP file',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}