import { NextRequest, NextResponse } from 'next/server';
import { validateApiKey } from '@/lib/api-auth';
import { hashApiKey } from '@/lib/api-keys';

export async function GET(request: NextRequest) {
  // Get the Authorization header
  const authHeader = request.headers.get('authorization');

  if (!authHeader) {
    return NextResponse.json({ error: 'No auth header' });
  }

  const token = authHeader.substring(7).trim();
  const hash = hashApiKey(token);

  // Validate the API key
  const authResult = await validateApiKey(request);

  return NextResponse.json({
    token_prefix: token.substring(0, 8),
    hash_first_8: hash.substring(0, 8),
    validation_result: authResult,
    env_check: {
      has_service_role: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      has_url: !!process.env.NEXT_PUBLIC_SUPABASE_URL
    }
  });
}