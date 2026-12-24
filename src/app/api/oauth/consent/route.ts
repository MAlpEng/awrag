import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { z } from 'zod';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getUser } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/types';
import { logOAuthEvent, getClientInfo } from '@/lib/oauth/audit';
import { checkRateLimit, rateLimitResponse, getRateLimitIdentifier } from '@/lib/oauth/rate-limit';

const consentRequestSchema = z.object({
  client_id: z.string().min(1, 'client_id is required'),
  redirect_uri: z.string().url('redirect_uri must be a valid URL'),
  state: z.string().optional(),
  approved: z.boolean(),
});

type ConsentRequest = z.infer<typeof consentRequestSchema>;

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

export async function POST(request: NextRequest) {
  const identifier = getRateLimitIdentifier(request);
  const rateLimitResult = checkRateLimit(identifier);

  if (!rateLimitResult.allowed) {
    return rateLimitResponse(rateLimitResult.retryAfter!);
  }

  const { ip, userAgent } = getClientInfo(request);

  try {
    const body = await request.json();

    const validationResult = consentRequestSchema.safeParse(body);
    if (!validationResult.success) {
      const firstError = validationResult.error.errors[0];
      return errorResponse(
        'invalid_request',
        firstError.message,
        400
      );
    }

    const { client_id, redirect_uri, state, approved } = validationResult.data;

    const user = await getUser();

    if (!user) {
      return errorResponse(
        'unauthorized',
        'User must be authenticated to grant consent',
        401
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

    if (!approved) {
      await logOAuthEvent({
        eventType: 'consent_denied',
        clientId: client_id,
        userId: user.id,
        ipAddress: ip,
        userAgent,
        success: true
      });

      const callbackUrl = new URL(redirect_uri);
      callbackUrl.searchParams.set('error', 'access_denied');
      callbackUrl.searchParams.set('error_description', 'User denied authorization');
      if (state) {
        callbackUrl.searchParams.set('state', state);
      }

      return NextResponse.json({
        redirect_url: callbackUrl.toString()
      });
    }

    const { error: consentError } = await supabase
      .from('user_consents')
      .insert({
        user_id: user.id,
        consent_type: `oauth_${client_id}`,
        consent_given: true,
        ip_address: ip,
        user_agent: userAgent,
      });

    if (consentError) {
      console.error('Failed to record user consent:', consentError);
      return errorResponse(
        'server_error',
        'Failed to record consent',
        500
      );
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
      eventType: 'consent_granted',
      clientId: client_id,
      userId: user.id,
      ipAddress: ip,
      userAgent,
      success: true
    });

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

    return NextResponse.json({
      redirect_url: callbackUrl.toString()
    });

  } catch (error) {
    console.error('Consent endpoint error:', error);
    return errorResponse(
      'server_error',
      'An unexpected error occurred',
      500
    );
  }
}
