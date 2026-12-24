import { NextResponse } from 'next/server';

/**
 * OAuth 2.0 Protected Resource Metadata (RFC 9728)
 *
 * This endpoint provides metadata about the RAGBox MCP server as an OAuth 2.0
 * protected resource, enabling OAuth clients (like Claude.ai) to discover
 * the appropriate authorization servers and required scopes.
 *
 * Used by:
 * - Claude.ai MCP custom connectors for OAuth 2.1 discovery
 * - MCP clients implementing OAuth 2.1 Resource Server flows
 * - Any OAuth client needing to access RAGBox MCP endpoints
 */
export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://awrag.io';

  const metadata = {
    // Core OAuth 2.0 Protected Resource Metadata (RFC 9728)
    resource: `${baseUrl}/api/v1/mcp`,

    // Authorization servers trusted by this resource
    authorization_servers: [baseUrl],

    // Supported scopes with descriptions
    scopes_supported: {
      'claudeai': 'Claude.ai full access (read + write documents)',
      'read:documents': 'Read access to user documents and search functionality',
      'write:documents': 'Write access to create and modify documents'
    },

    // Bearer token methods supported by this resource server
    bearer_methods_supported: ['header'],

    // Token introspection and validation endpoints
    token_introspection_endpoint: `${baseUrl}/api/oauth/introspect`,

    // Resource documentation
    resource_documentation: `${baseUrl}/docs/mcp`,

    // Resource server information
    resource_server_metadata: {
      name: 'RAGBox MCP Server',
      version: '1.0.0',
      description: 'Universal RAG-as-a-Service MCP endpoint for document search and retrieval'
    },

    // Security and compliance
    resource_signing_alg_values_supported: ['RS256'],

    // OAuth 2.1 compliance features
    pkce_required: true,
    authorization_response_iss_parameter_supported: true,

    // Additional metadata for MCP clients
    mcp_protocol_version: '2025-03-26',
    supported_transports: ['http'],

    // Client capabilities requirements
    client_registration_types_supported: ['dynamic'],

    // Token format and validation
    token_format: 'jwt',
    token_validation_method: 'local',

    // Resource owner information policies
    resource_owner_password_credentials_supported: false,

    // Error handling
    error_uris_supported: true,
    error_uri: `${baseUrl}/docs/errors`
  };

  return NextResponse.json(metadata, {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600', // Cache for 1 hour
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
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
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
  });
}