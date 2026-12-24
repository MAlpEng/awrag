import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    console.log('Testing Supabase connection...');

    const supabase = await createClient();
    console.log('Supabase client created');

    // Test basic connection
    const startTime = Date.now();
    const { data, error } = await supabase
      .from('projects')
      .select('count(*)')
      .single();

    const endTime = Date.now();
    const duration = endTime - startTime;

    console.log('Query completed in', duration, 'ms');

    if (error) {
      console.error('Supabase error:', error);
      return NextResponse.json({
        success: false,
        error: error.message,
        duration: duration + 'ms'
      });
    }

    // Test auth
    const authStartTime = Date.now();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    const authEndTime = Date.now();
    const authDuration = authEndTime - authStartTime;

    console.log('Auth check completed in', authDuration, 'ms');

    return NextResponse.json({
      success: true,
      message: 'Supabase connection working',
      queryDuration: duration + 'ms',
      authDuration: authDuration + 'ms',
      authStatus: user ? 'authenticated' : 'not authenticated',
      authError: authError?.message || null,
      userData: user ? { id: user.id, email: user.email } : null
    });

  } catch (error) {
    console.error('Test failed:', error);
    return NextResponse.json({
      success: false,
      error: String(error)
    }, { status: 500 });
  }
}