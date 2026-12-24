import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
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

    // Ensure user's Default Project exists
    const { data: defaultProject } = await supabase
      .from('projects')
      .select('id')
      .eq('name', 'Default Project')
      .eq('user_id', user.id)
      .single();

    if (!defaultProject) {
      const { error: createError } = await supabase
        .from('projects')
        .insert({
          name: 'Default Project',
          description: 'Default project for organizing documents',
          user_id: user.id
        });

      if (createError && createError.code !== '23505') {
        console.error('Failed to create default project:', createError);
      }
    }

    // Fetch user's projects with real document counts and file sizes
    const { data: projects, error } = await supabase
      .from('projects')
      .select(`
        id,
        name,
        description,
        created_at,
        updated_at,
        documents(id, file_size)
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Database error:', error);
      return NextResponse.json(
        { success: false, error: 'Failed to fetch projects' },
        { status: 500 }
      );
    }

    // Calculate real document counts and file sizes
    const projectsWithStats = projects?.map(project => ({
      id: project.id,
      name: project.name,
      description: project.description,
      created_at: project.created_at,
      updated_at: project.updated_at,
      document_count: project.documents?.length || 0,
      total_size: project.documents?.reduce((sum: number, doc: any) => sum + (doc.file_size || 0), 0) || 0
    })) || [];

    return NextResponse.json({
      success: true,
      data: projectsWithStats
    });

  } catch (error) {
    console.error('API error:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const { name, description } = body;

    if (!name || typeof name !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Project name is required' },
        { status: 400 }
      );
    }

    // Create new project for authenticated user
    const { data: project, error } = await supabase
      .from('projects')
      .insert({
        name: name.trim(),
        description: description?.trim() || null,
        user_id: user.id
      })
      .select()
      .single();

    if (error) {
      console.error('Database error:', error);

      if (error.code === '23505') {
        return NextResponse.json(
          { success: false, error: 'A project with this name already exists' },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { success: false, error: 'Failed to create project' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ...project,
        document_count: 0,
        total_size: 0
      },
      message: 'Project created successfully'
    });

  } catch (error) {
    console.error('API error:', error);
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    );
  }
}