import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { z } from 'zod';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getUser } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/types';
import { logOAuthEvent, getClientInfo } from '@/lib/oauth/audit';
import { checkRateLimit, rateLimitResponse, getRateLimitIdentifier } from '@/lib/oauth/rate-limit';

const authorizeRequestSchema = z.object({
  client_id: z.string().min(1, 'client_id is required'),
  redirect_uri: z.string().url('redirect_uri must be a valid URL'),
  state: z.string().optional(),
  resource: z.string().url('resource must be a valid URL').optional(), // RFC8707 Resource Indicators
});

type AuthorizeRequest = z.infer<typeof authorizeRequestSchema>;

interface OAuthError {
  error: string;
  error_description?: string;
}

function createServiceRoleClient() {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  }

  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    }
  );
}

function errorResponse(error: string, description?: string, status: number = 400): NextResponse {
  const response: OAuthError = {
    error,
    ...(description && { error_description: description })
  };

  return NextResponse.json(response, { status });
}

export async function GET(request: NextRequest) {
  const identifier = getRateLimitIdentifier(request);
  const rateLimitResult = checkRateLimit(identifier);

  if (!rateLimitResult.allowed) {
    return rateLimitResponse(rateLimitResult.retryAfter!);
  }

  const { ip, userAgent } = getClientInfo(request);

  try {
    const { searchParams } = new URL(request.url);

    const queryParams = {
      client_id: searchParams.get('client_id'),
      redirect_uri: searchParams.get('redirect_uri'),
      state: searchParams.get('state') || undefined,
      resource: searchParams.get('resource') || undefined, // RFC8707 Resource Indicators
    };

    const validationResult = authorizeRequestSchema.safeParse(queryParams);
    if (!validationResult.success) {
      const firstError = validationResult.error.errors[0];
      return errorResponse(
        'invalid_request',
        firstError.message,
        400
      );
    }

    const { client_id, redirect_uri, state, resource } = validationResult.data;

    // RFC8707 Resource Indicators validation
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://awrag.io';
    const validResources = [
      `${baseUrl}/api/v1/mcp`,
      `${baseUrl}/api/v1`
    ];

    if (resource && !validResources.includes(resource)) {
      return errorResponse(
        'invalid_target',
        `Invalid resource parameter. Must be one of: ${validResources.join(', ')}`,
        400
      );
    }

    const supabase = createServiceRoleClient();

    const { data: client, error: clientError } = await supabase
      .from('oauth_clients')
      .select('client_id, redirect_uris')
      .eq('client_id', client_id)
      .single();

    if (clientError || !client) {
      return errorResponse(
        'invalid_client',
        `OAuth client '${client_id}' not found`,
        400
      );
    }

    if (!client.redirect_uris || !Array.isArray(client.redirect_uris)) {
      return errorResponse(
        'server_error',
        'Client redirect URIs not properly configured',
        500
      );
    }

    if (!client.redirect_uris.includes(redirect_uri)) {
      return errorResponse(
        'invalid_redirect_uri',
        `Redirect URI '${redirect_uri}' is not allowed for this client`,
        400
      );
    }

    const user = await getUser();

    if (!user) {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://awrag.io';
      const returnUrl = `/api/oauth/authorize?${searchParams.toString()}`;
      const loginUrl = `/login?return_to=${encodeURIComponent(returnUrl)}`;
      return NextResponse.redirect(new URL(loginUrl, baseUrl));
    }

    const { data: existingConsent } = await supabase
      .from('user_consents')
      .select('id')
      .eq('user_id', user.id)
      .eq('consent_type', `oauth_${client_id}`)
      .eq('consent_given', true)
      .single();

    if (!existingConsent) {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://awrag.io';
      const consentUrl = `/oauth/consent?client_id=${encodeURIComponent(client_id)}&redirect_uri=${encodeURIComponent(redirect_uri)}${state ? `&state=${encodeURIComponent(state)}` : ''}${resource ? `&resource=${encodeURIComponent(resource)}` : ''}`;
      return NextResponse.redirect(new URL(consentUrl, baseUrl));
    }

    const authorizationCode = randomBytes(32).toString('hex');

    const { error: insertError } = await supabase
      .from('oauth_authorization_codes')
      .insert({
        code: authorizationCode,
        client_id: client_id,
        user_id: user.id,
        redirect_uri: redirect_uri,
      });

    if (insertError) {
      console.error('Failed to create authorization code:', insertError);
      return errorResponse(
        'server_error',
        'Failed to generate authorization code',
        500
      );
    }

    await logOAuthEvent({
      eventType: 'authorization_code_created',
      clientId: client_id,
      userId: user.id,
      ipAddress: ip,
      userAgent,
      success: true
    });

    const callbackUrl = new URL(redirect_uri);
    callbackUrl.searchParams.set('code', authorizationCode);
    if (state) {
      callbackUrl.searchParams.set('state', state);
    }

    return NextResponse.redirect(callbackUrl.toString());

  } catch (error) {
    console.error('Authorization endpoint error:', error);
    return errorResponse(
      'server_error',
      'An unexpected error occurred',
      500
    );
  }
}
