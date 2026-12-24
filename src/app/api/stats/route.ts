import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  try {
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
    } catch {
      return NextResponse.json(
        { success: false, error: 'Authentication service temporarily unavailable' },
        { status: 503 }
      );
    }

    const [projectsResult, documentsResult] = await Promise.all([
      supabase
        .from('projects')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id),
      supabase
        .from('documents')
        .select('file_size, status')
        .eq('user_id', user.id),
    ]);

    const totalProjects = projectsResult.count || 0;
    const docs = documentsResult.data || [];
    const totalDocuments = docs.length;
    const totalStorage = docs.reduce((sum, d) => sum + (d.file_size || 0), 0);
    const processedDocuments = docs.filter(d => d.status === 'completed').length;

    return NextResponse.json({
      success: true,
      data: {
        totalProjects,
        totalDocuments,
        totalStorage,
        processedDocuments,
      },
    });
  } catch (error) {
    console.error('Stats API error:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}
