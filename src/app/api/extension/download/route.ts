import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { readFile } from 'fs/promises';
import { join } from 'path';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get fileName from request body
    const body = await request.json();
    const { fileName } = body;

    if (!fileName || typeof fileName !== 'string') {
      return NextResponse.json({ error: 'fileName is required' }, { status: 400 });
    }

    // Whitelist validation - only allow specific extension files
    const allowedFiles = [
      'awrag-extension-pro-chrome-v5.9.0.zip',
      'awrag-extension-pro-firefox-v5.9.0.zip',
      'awrag-extension-pro-chrome-v5.8.0.zip',
      'awrag-extension-pro-chrome-v5.7.0.zip',
      'awrag-extension-pro-firefox-v5.8.0.zip',
      'awrag-extension-pro-firefox-v5.7.0.zip'
    ];

    if (!allowedFiles.includes(fileName)) {
      return NextResponse.json({ error: 'Invalid fileName' }, { status: 400 });
    }

    // Track the download
    const { error: insertError } = await supabase
      .from('extension_downloads')
      .insert({
        user_id: user.id,
        downloaded_at: new Date().toISOString()
      });

    if (insertError) {
      console.error('Failed to track download:', insertError);
      // Continue anyway - don't block download for tracking failures
    }

    // Serve the file
    const filePath = join(process.cwd(), 'public', 'downloads', fileName);
    const fileBuffer = await readFile(filePath);

    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': fileBuffer.length.toString(),
      },
    });

  } catch (error) {
    console.error('Download API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}