import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { z } from 'zod';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';
import { logOAuthEvent, getClientInfo } from '@/lib/oauth/audit';
import { checkRateLimit, rateLimitResponse, getRateLimitIdentifier } from '@/lib/oauth/rate-limit';

const tokenRequestSchema = z.object({
  grant_type: z.string().min(1, 'grant_type is required'),
  code: z.string().optional(),
  refresh_token: z.string().optional(),
  client_id: z.string().min(1, 'client_id is required'),
  client_secret: z.string().min(1, 'client_secret is required'),
  redirect_uri: z.string().url('redirect_uri must be a valid URL').optional(),
  resource: z.string().url('resource must be a valid URL').optional(), // RFC8707 Resource Indicators
});

type TokenRequest = z.infer<typeof tokenRequestSchema>;

interface OAuthError {
  error: string;
  error_description?: string;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
  resource?: string; // RFC8707 - Echo back the resource parameter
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

async function parseRequestBody(request: NextRequest): Promise<unknown> {
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    return await request.json();
  }

  if (contentType.includes('application/x-www-form-urlencoded')) {
    const formData = await request.formData();
    const body: Record<string, string> = {};
    formData.forEach((value, key) => {
      body[key] = value.toString();
    });
    return body;
  }

  return await request.json();
}

export async function POST(request: NextRequest) {
  const identifier = getRateLimitIdentifier(request);
  const rateLimitResult = checkRateLimit(identifier);

  if (!rateLimitResult.allowed) {
    return rateLimitResponse(rateLimitResult.retryAfter!);
  }

  const { ip, userAgent } = getClientInfo(request);

  try {
    let body: unknown;

    try {
      body = await parseRequestBody(request);
    } catch (parseError) {
      return errorResponse(
        'invalid_request',
        'Request body must be valid JSON or form-urlencoded',
        400
      );
    }

    const validationResult = tokenRequestSchema.safeParse(body);
    if (!validationResult.success) {
      const firstError = validationResult.error.errors[0];
      return errorResponse(
        'invalid_request',
        firstError.message,
        400
      );
    }

    const { grant_type, code, refresh_token, client_id, client_secret, redirect_uri, resource } = validationResult.data;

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

    if (grant_type !== 'authorization_code' && grant_type !== 'refresh_token') {
      return errorResponse(
        'unsupported_grant_type',
        `Grant type '${grant_type}' is not supported`,
        400
      );
    }

    const supabase = createServiceRoleClient();

    const { data: clientValidation, error: clientValidationError } = await supabase
      .rpc('validate_oauth_client', {
        p_client_id: client_id,
        p_client_secret: client_secret
      });

    if (clientValidationError || !clientValidation) {
      console.error('Client validation error:', clientValidationError);

      await logOAuthEvent({
        eventType: 'invalid_client',
        clientId: client_id,
        ipAddress: ip,
        userAgent,
        success: false,
        errorMessage: 'Invalid client credentials'
      });

      return errorResponse(
        'invalid_client',
        'Invalid client credentials',
        401
      );
    }

    if (grant_type === 'refresh_token') {
      if (!refresh_token) {
        return errorResponse(
          'invalid_request',
          'refresh_token is required for refresh_token grant type',
          400
        );
      }

      const { data: refreshTokenRecords, error: refreshTokenError } = await supabase
        .rpc('validate_oauth_refresh_token', {
          p_token: refresh_token
        });

      const refreshTokenRecord = refreshTokenRecords?.[0];

      if (refreshTokenError || !refreshTokenRecord) {
        await logOAuthEvent({
          eventType: 'invalid_grant',
          clientId: client_id,
          ipAddress: ip,
          userAgent,
          success: false,
          errorMessage: 'Invalid or expired refresh token'
        });

        return errorResponse(
          'invalid_grant',
          'Invalid or expired refresh token',
          400
        );
      }

      if (refreshTokenRecord.revoked) {
        return errorResponse(
          'invalid_grant',
          'Refresh token has been revoked',
          400
        );
      }

      if (new Date(refreshTokenRecord.expires_at) < new Date()) {
        return errorResponse(
          'invalid_grant',
          'Refresh token has expired',
          400
        );
      }

      if (refreshTokenRecord.client_id !== client_id) {
        return errorResponse(
          'invalid_grant',
          'Refresh token was issued to a different client',
          400
        );
      }

      const newAccessToken = randomBytes(32).toString('hex');

      const { data: newAccessTokenRecord, error: newAccessTokenError } = await supabase
        .rpc('insert_oauth_access_token', {
          p_token: newAccessToken,
          p_client_id: client_id,
          p_user_id: refreshTokenRecord.user_id
        })
        .single();

      if (newAccessTokenError || !newAccessTokenRecord) {
        console.error('Failed to create new access token:', newAccessTokenError);
        return errorResponse(
          'server_error',
          'Failed to generate new access token',
          500
        );
      }

      await logOAuthEvent({
        eventType: 'token_refresh',
        clientId: client_id,
        userId: refreshTokenRecord.user_id,
        ipAddress: ip,
        userAgent,
        success: true
      });

      const tokenResponse: TokenResponse = {
        access_token: newAccessToken,
        token_type: 'Bearer',
        expires_in: 3600,
        refresh_token: refresh_token,
        scope: 'read:documents write:documents',
        ...(resource && { resource }) // RFC8707 - Echo back resource if provided
      };

      return NextResponse.json(tokenResponse, { status: 200 });
    }

    if (!code) {
      return errorResponse(
        'invalid_request',
        'code is required for authorization_code grant type',
        400
      );
    }

    if (!redirect_uri) {
      return errorResponse(
        'invalid_request',
        'redirect_uri is required for authorization_code grant type',
        400
      );
    }

    const { data: authCode, error: codeError } = await supabase
      .from('oauth_authorization_codes')
      .select('id, client_id, user_id, redirect_uri, expires_at, used')
      .eq('code', code)
      .single();

    if (codeError || !authCode) {
      await logOAuthEvent({
        eventType: 'invalid_grant',
        clientId: client_id,
        ipAddress: ip,
        userAgent,
        success: false,
        errorMessage: 'Invalid or expired authorization code'
      });

      return errorResponse(
        'invalid_grant',
        'Invalid or expired authorization code',
        400
      );
    }

    if (authCode.used) {
      return errorResponse(
        'invalid_grant',
        'Authorization code already used',
        400
      );
    }

    if (new Date(authCode.expires_at) < new Date()) {
      return errorResponse(
        'invalid_grant',
        'Authorization code has expired',
        400
      );
    }

    if (authCode.client_id !== client_id) {
      return errorResponse(
        'invalid_grant',
        'Authorization code was issued to a different client',
        400
      );
    }

    if (authCode.redirect_uri !== redirect_uri) {
      return errorResponse(
        'invalid_grant',
        'Redirect URI does not match the one used in authorization request',
        400
      );
    }

    const accessToken = randomBytes(32).toString('hex');
    const refreshToken = randomBytes(32).toString('hex');

    const { data: accessTokenRecord, error: accessTokenError } = await supabase
      .rpc('insert_oauth_access_token', {
        p_token: accessToken,
        p_client_id: client_id,
        p_user_id: authCode.user_id
      })
      .single();

    if (accessTokenError || !accessTokenRecord) {
      console.error('Failed to create access token:', accessTokenError);
      return errorResponse(
        'server_error',
        'Failed to generate access token',
        500
      );
    }

    const { error: refreshTokenError } = await supabase
      .rpc('insert_oauth_refresh_token', {
        p_token: refreshToken,
        p_access_token_id: accessTokenRecord.id,
        p_client_id: client_id,
        p_user_id: authCode.user_id
      });

    if (refreshTokenError) {
      console.error('Failed to create refresh token:', refreshTokenError);
      return errorResponse(
        'server_error',
        'Failed to generate refresh token',
        500
      );
    }

    const { error: markUsedError } = await supabase
      .from('oauth_authorization_codes')
      .update({ used: true })
      .eq('id', authCode.id);

    if (markUsedError) {
      console.error('Failed to mark code as used:', markUsedError);
    }

    await logOAuthEvent({
      eventType: 'token_issued',
      clientId: client_id,
      userId: authCode.user_id,
      ipAddress: ip,
      userAgent,
      success: true
    });

    const tokenResponse: TokenResponse = {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: refreshToken,
      scope: 'read:documents write:documents',
      ...(resource && { resource }) // RFC8707 - Echo back resource if provided
    };

    return NextResponse.json(tokenResponse, { status: 200 });

  } catch (error) {
    console.error('Token endpoint error:', error);
    return errorResponse(
      'server_error',
      'An unexpected error occurred',
      500
    );
  }
}
