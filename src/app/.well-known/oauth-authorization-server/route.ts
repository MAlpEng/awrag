import { NextResponse } from 'next/server';

/**
 * OAuth 2.0 Authorization Server Metadata (RFC 8414)
 *
 * This endpoint provides discovery information for OAuth 2.0 clients
 * to automatically configure authentication with RAGBox.
 *
 * Used by:
 * - Claude.ai MCP custom connectors
 * - Other OAuth 2.0 clients for automatic configuration discovery
 */
export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://awrag.io';

  const metadata = {
    // Core OAuth 2.0 server metadata (RFC 8414)
    issuer: baseUrl,
    authorization_endpoint: `${baseUrl}/api/oauth/authorize`,
    token_endpoint: `${baseUrl}/api/oauth/token`,

    // Supported response types and grant types
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],

    // Token endpoint authentication methods
    token_endpoint_auth_methods_supported: [
      'client_secret_post',
      'client_secret_basic',
      'none' // For public clients (e.g., Claude mobile) with PKCE
    ],

    // Dynamic Client Registration endpoint (RFC 7591)
    registration_endpoint: `${baseUrl}/.well-known/oauth-registration`,

    // Supported scopes for RAGBox API access
    scopes_supported: [
      'claudeai',       // Claude.ai hardcoded scope (maps to full access)
      'read:documents',
      'write:documents'
    ],

    // OAuth 2.0 parameters supported
    response_modes_supported: ['query'],

    // Additional server capabilities
    revocation_endpoint: `${baseUrl}/api/oauth/revoke`,
    revocation_endpoint_auth_methods_supported: [
      'client_secret_post',
      'client_secret_basic'
    ],

    // PKCE support (mandatory for OAuth 2.1)
    code_challenge_methods_supported: ['S256'],
    require_pushed_authorization_requests: false,

    // OAuth 2.1 and RFC 8707 Resource Indicators support
    resource_indicators_supported: true,
    authorization_response_iss_parameter_supported: true,

    // RFC 9728 Protected Resource Metadata endpoint
    protected_resource_metadata_endpoint: `${baseUrl}/.well-known/oauth-protected-resource`,

    // Server information
    service_documentation: `${baseUrl}/docs`,
    privacy_policy_uri: `${baseUrl}/privacy-policy`,
    support_email: 'support@awrag.io',

    // Token endpoint capabilities
    token_endpoint_auth_signing_alg_values_supported: ['RS256'],

    // Additional OAuth 2.1 compliance
    require_request_uri_registration: false,
    request_parameter_supported: false,
    request_uri_parameter_supported: false,

    // Supported claims and features
    claims_supported: [
      'sub',      // Subject (user ID)
      'aud',      // Audience (client ID)
      'iss',      // Issuer
      'exp',      // Expiration time
      'iat',      // Issued at
      'scope'     // Granted scopes
    ]
  };

  return NextResponse.json(metadata, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600', // Cache for 1 hour
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

/**
 * Handle OPTIONS preflight requests for CORS
 */
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}
