import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import crypto from 'crypto';

/**
 * Dynamic Client Registration (DCR) Endpoint - RFC 7591
 *
 * Allows OAuth clients (like Claude.ai) to automatically register themselves
 * without requiring manual client credential provisioning.
 *
 * This is required for Claude MCP custom connectors to work properly.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Parse registration request
    const body = await request.json();
    const {
      client_name,
      redirect_uris = [],
      grant_types = ['authorization_code'],
      response_types = ['code'],
      token_endpoint_auth_method = 'none',
    } = body;

    // Validate required fields per RFC 7591
    if (!client_name || !redirect_uris || redirect_uris.length === 0) {
      return NextResponse.json(
        {
          error: 'invalid_client_metadata',
          error_description: 'Missing required fields: client_name and redirect_uris are required'
        },
        { status: 400 }
      );
    }

    // Validate redirect URIs - only allow Claude.ai callback URLs
    const allowedCallbacks = [
      'https://claude.ai/api/mcp/auth_callback',
      'https://claude.com/api/mcp/auth_callback'
    ];

    const invalidUris = redirect_uris.filter(
      (uri: string) => !allowedCallbacks.includes(uri)
    );

    if (invalidUris.length > 0) {
      return NextResponse.json(
        {
          error: 'invalid_redirect_uri',
          error_description: `Only Claude.ai callback URLs are allowed. Invalid URIs: ${invalidUris.join(', ')}`
        },
        { status: 400 }
      );
    }

    // Generate unique client_id
    const clientId = `claude-mcp-${crypto.randomUUID()}`;

    // Insert client into database
    // For public clients (auth_method: "none"), client_secret_hash is NULL
    const { data: client, error: dbError } = await supabase
      .from('oauth_clients')
      .insert({
        client_id: clientId,
        client_secret_hash: null, // Public client - no secret
        name: client_name,
        redirect_uris: redirect_uris,
        grant_types: grant_types,
        response_types: response_types,
        token_endpoint_auth_method: token_endpoint_auth_method
      })
      .select()
      .single();

    if (dbError) {
      console.error('DCR database error:', dbError);
      return NextResponse.json(
        {
          error: 'server_error',
          error_description: 'Failed to register client'
        },
        { status: 500 }
      );
    }

    // Return successful registration response per RFC 7591
    const registrationResponse = {
      client_id: client.client_id,
      client_name: client.name,
      redirect_uris: client.redirect_uris,
      grant_types: client.grant_types,
      response_types: client.response_types,
      token_endpoint_auth_method: client.token_endpoint_auth_method,
      // Include registration timestamp
      client_id_issued_at: Math.floor(new Date(client.created_at).getTime() / 1000)
    };

    return NextResponse.json(registrationResponse, {
      status: 201,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      }
    });

  } catch (error) {
    console.error('DCR endpoint error:', error);
    return NextResponse.json(
      {
        error: 'server_error',
        error_description: 'Internal server error during client registration'
      },
      { status: 500 }
    );
  }
}

/**
 * Handle OPTIONS preflight requests for CORS
 */
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    }
  });
}
