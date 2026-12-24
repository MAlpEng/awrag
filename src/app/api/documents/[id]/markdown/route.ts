import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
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

    const { id } = await params;

    const { data: document, error: docError } = await supabase
      .from('documents')
      .select('markdown_path, original_name, user_id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (docError || !document) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    if (!document.markdown_path) {
      return NextResponse.json(
        { success: false, error: 'Markdown version not available for this document' },
        { status: 404 }
      );
    }

    const { data: fileData, error: storageError } = await supabase.storage
      .from('ragbox-docs')
      .download(document.markdown_path);

    if (storageError || !fileData) {
      console.error('Storage download error:', storageError);
      return NextResponse.json(
        { success: false, error: 'Failed to fetch markdown from storage' },
        { status: 500 }
      );
    }

    const markdownContent = await fileData.text();
    const baseName = document.original_name.replace(/\.[^.]+$/, '');
    const filename = `${baseName}.md`;

    return NextResponse.json(
      {
        success: true,
        data: {
          markdown: markdownContent,
          filename,
        },
      },
      {
        headers: {
          'Cache-Control': 'private, max-age=3600',
        },
      }
    );
  } catch (error) {
    console.error('Document markdown API error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}
