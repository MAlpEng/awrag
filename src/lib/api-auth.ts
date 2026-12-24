import { NextRequest, NextResponse } from 'next/server';
import type { APIResponse } from '@/types';
import { hasScope, validateApiKeyFromDb, type ApiScope } from './api-keys';
import { validateOAuthToken } from './auth/validateOAuthToken';
import { checkApiKeyRateLimit, isInternalCall } from './rate-limit';

/**
 * Antwort fuer eine fehlgeschlagene `authorize`-Pruefung. Setzt bei 429 den
 * `Retry-After`-Header (Sekunden), sonst koennen Clients nicht sauber zurueckweichen.
 */
export function authzFailureResponse(
  authz: AuthzResult,
  headers: Record<string, string> = {}
): NextResponse {
  const responseHeaders: Record<string, string> = { ...headers };
  if (authz.status === 429 && authz.retryAfter) {
    responseHeaders['Retry-After'] = String(authz.retryAfter);
  }
  return NextResponse.json(
    { success: false, error: authz.error },
    { status: authz.status ?? 401, headers: responseHeaders }
  );
}

export interface AuthResult {
  isValid: boolean;
  token?: string;
  userId?: string;
  error?: string;
}

/**
 * Validates the API key from the Authorization header
 * Checks the key against the database and returns the associated user_id
 */
export async function validateApiKey(request: NextRequest): Promise<AuthResult> {
  try {
    // Get the Authorization header
    const authHeader = request.headers.get('authorization');

    // Check if Authorization header exists
    if (!authHeader) {
      return {
        isValid: false,
        error: 'Missing Authorization header'
      };
    }

    // Check if it's a Bearer token
    if (!authHeader.startsWith('Bearer ')) {
      return {
        isValid: false,
        error: 'Invalid Authorization format. Use: Bearer <token>'
      };
    }

    // Extract the token
    const token = authHeader.substring(7).trim();

    // Check if token is not empty
    if (!token) {
      return {
        isValid: false,
        error: 'Empty Bearer token'
      };
    }

    // Validate the API key against database
    const validationResult = await validateApiKeyFromDb(token);

    if (!validationResult.isValid) {
      return {
        isValid: false,
        error: validationResult.error || 'Invalid API key'
      };
    }

    return {
      isValid: true,
      token: token,
      userId: validationResult.userId
    };
  } catch (error) {
    return {
      isValid: false,
      error: `Authentication error: ${String(error)}`
    };
  }
}

/**
 * Combined OAuth-then-API-key authorization result.
 * `scopes: []` means full access, so OAuth callers bypass the scope check.
 */
export interface AuthzResult {
  isValid: boolean;
  userId?: string;
  keyId?: string;
  scopes: string[];
  projectIds: string[] | null;
  viaOAuth: boolean;
  status: number;
  retryAfter?: number;
  error?: string;
}

/**
 * Authorize a request for a single scope: OAuth first, then API key.
 * Not yet called by any route; routes migrate to this helper separately.
 */
export async function authorize(
  request: NextRequest,
  scope: ApiScope
): Promise<AuthzResult> {
  const authHeader = request.headers.get('authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      isValid: false,
      scopes: [],
      projectIds: null,
      viaOAuth: false,
      status: 401,
      error: 'Missing or invalid Authorization header'
    };
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    return {
      isValid: false,
      scopes: [],
      projectIds: null,
      viaOAuth: false,
      status: 401,
      error: 'Empty Bearer token'
    };
  }

  const oauthResult = await validateOAuthToken(token);
  if (oauthResult.isValid) {
    return {
      isValid: true,
      userId: oauthResult.userId,
      keyId: undefined,
      scopes: [],
      projectIds: null,
      viaOAuth: true,
      status: 200
    };
  }

  const keyResult = await validateApiKeyFromDb(token);
  if (!keyResult.isValid) {
    return {
      isValid: false,
      scopes: [],
      projectIds: null,
      viaOAuth: false,
      status: 401,
      error: keyResult.error || 'Invalid API key'
    };
  }

  const scopes = keyResult.scopes ?? [];
  if (!hasScope(scopes, scope)) {
    return {
      isValid: false,
      userId: keyResult.userId,
      keyId: keyResult.keyId,
      scopes,
      projectIds: keyResult.projectIds ?? null,
      viaOAuth: false,
      status: 403,
      error: `API key missing scope: ${scope}`
    };
  }

  // Rate limit only after scopes pass, so rejected calls cost no budget.
  // Internal calls (MCP -> REST on the same instance) are skipped: the outer MCP
  // request already consumed its token, otherwise every tool call costs two.
  if (keyResult.userId && !isInternalCall(request)) {
    const gate = checkApiKeyRateLimit(keyResult.keyId ?? keyResult.userId ?? 'unknown');
    if (!gate.allowed) {
      return {
        isValid: false,
        userId: keyResult.userId,
        keyId: keyResult.keyId,
        scopes,
        projectIds: keyResult.projectIds ?? null,
        viaOAuth: false,
        status: 429,
        retryAfter: Math.max(1, Math.ceil(gate.retryAfterMs / 1000)),
        error: 'Rate limit exceeded'
      };
    }
  }

  return {
    isValid: true,
    userId: keyResult.userId,
    keyId: keyResult.keyId,
    scopes,
    projectIds: keyResult.projectIds ?? null,
    viaOAuth: false,
    status: 200
  };
}

/**
 * Helper function to create an unauthorized response
 */
export function unauthorizedResponse(
  message: string = 'Unauthorized',
  corsHeaders?: Record<string, string>
): NextResponse {
  const response: APIResponse = {
    success: false,
    error: message
  };

  return NextResponse.json(response, {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Bearer realm="awRAG API", charset="UTF-8"',
      ...(corsHeaders || {})
    }
  });
}

/**
 * Helper function to create a standard error response
 */
export function errorResponse(
  message: string,
  status: number = 500,
  details?: Record<string, unknown>,
  corsHeaders?: Record<string, string>
): NextResponse {
  const response: APIResponse = {
    success: false,
    error: message,
    ...(details && { message: JSON.stringify(details) })
  };

  return NextResponse.json(response, {
    status,
    headers: corsHeaders || {}
  });
}