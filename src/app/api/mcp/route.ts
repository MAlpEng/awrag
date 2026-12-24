import { NextRequest, NextResponse } from 'next/server';
import { validateOAuthToken } from '@/lib/auth/validateOAuthToken';

// ============================================================================
// Type Definitions - JSON-RPC 2.0
// ============================================================================

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: number | string | null;
  method: string;
  params?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number | string | null;
  result?: unknown;
  error?: JsonRpcError;
}

interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

interface MCPToolCall {
  name: string;
  arguments: {
    query: string;
    project_ids?: string[];
    limit?: number;
  };
}

// ============================================================================
// Constants
// ============================================================================

const MCP_VERSION = '2025-03-26';
const SERVER_NAME = 'ragbox-mcp-server';
const SERVER_VERSION = '1.0.0';

// JSON-RPC 2.0 Error Codes
const ERROR_CODES = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
} as const;

// ============================================================================
// Helper Functions - Response Builders
// ============================================================================

function jsonRpcSuccess(id: number | string | null, result: unknown): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    result,
  };
}

function jsonRpcError(
  id: number | string | null,
  code: number,
  message: string,
  data?: unknown
): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
      ...(data && { data }),
    },
  };
}

// ============================================================================
// Method Handlers
// ============================================================================

function handleInitialize(id: number | string | null): JsonRpcResponse {
  return jsonRpcSuccess(id, {
    protocolVersion: MCP_VERSION,
    capabilities: {
      tools: { listChanged: true },
    },
    serverInfo: {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
  });
}

function handleToolsList(id: number | string | null): JsonRpcResponse {
  return jsonRpcSuccess(id, {
    tools: [
      {
        name: 'search_documents',
        description:
          'Search RAGBox documents using vector similarity. Returns relevant document chunks with metadata from your uploaded documents.',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'The search query text to find relevant documents',
            },
            project_ids: {
              type: 'array',
              items: {
                type: 'string',
                format: 'uuid',
              },
              description: 'Optional: Filter results by specific project UUIDs',
            },
            limit: {
              type: 'integer',
              minimum: 1,
              maximum: 20,
              default: 5,
              description: 'Number of documents returned (default: 5)',
            },
          },
          required: ['query'],
        },
        annotations: {
          title: 'Search Documents',
          readOnlyHint: true,
          destructiveHint: false,
        },
      },
    ],
  });
}

async function handleToolsCall(
  id: number | string | null,
  params: unknown,
  userId: string,
  oauthToken: string,
  request: NextRequest
): Promise<JsonRpcResponse> {
  try {
    // Validate params structure
    if (!params || typeof params !== 'object') {
      return jsonRpcError(
        id,
        ERROR_CODES.INVALID_PARAMS,
        'Invalid params: expected object',
        { received: typeof params }
      );
    }

    const toolCall = params as { name?: string; arguments?: unknown };

    // Validate tool name
    if (toolCall.name !== 'search_documents') {
      return jsonRpcError(
        id,
        ERROR_CODES.INVALID_PARAMS,
        'Unknown tool',
        { toolName: toolCall.name, available: ['search_documents'] }
      );
    }

    // Validate arguments
    if (!toolCall.arguments || typeof toolCall.arguments !== 'object') {
      return jsonRpcError(
        id,
        ERROR_CODES.INVALID_PARAMS,
        'Invalid tool arguments: expected object',
        { received: typeof toolCall.arguments }
      );
    }

    const args = toolCall.arguments as MCPToolCall['arguments'];

    // Validate query is present
    if (!args.query || typeof args.query !== 'string') {
      return jsonRpcError(
        id,
        ERROR_CODES.INVALID_PARAMS,
        'Missing or invalid "query" parameter',
        { received: typeof args.query }
      );
    }

    // Construct internal API call to /api/v1/search
    const searchUrl = new URL('/api/v1/search', request.url);
    const searchPayload = {
      query: args.query,
      ...(args.project_ids && { project_ids: args.project_ids }),
      ...(args.limit && { limit: args.limit }),
    };

    console.log('[MCP] Forwarding to /api/v1/search:', {
      query: args.query,
      userId,
      limit: args.limit || 5,
    });

    // Call internal search API with same OAuth token
    const searchResponse = await fetch(searchUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${oauthToken}`,
      },
      body: JSON.stringify(searchPayload),
    });

    if (!searchResponse.ok) {
      console.error('[MCP] Search API error:', searchResponse.status, searchResponse.statusText);
      return jsonRpcError(
        id,
        ERROR_CODES.INTERNAL_ERROR,
        'Search failed',
        {
          status: searchResponse.status,
          statusText: searchResponse.statusText,
        }
      );
    }

    const searchData = await searchResponse.json();

    // Check if search was successful
    if (!searchData.success) {
      console.error('[MCP] Search returned error:', searchData.error);
      return jsonRpcError(
        id,
        ERROR_CODES.INTERNAL_ERROR,
        'Search failed',
        { reason: searchData.error }
      );
    }

    // Format results as MCP text content
    const results = searchData.data?.results || [];
    const formattedText = formatSearchResults(results, args.query);

    return jsonRpcSuccess(id, {
      content: [
        {
          type: 'text',
          text: formattedText,
        },
      ],
      isError: false,
    });
  } catch (error) {
    console.error('[MCP] tools/call error:', error);
    return jsonRpcError(
      id,
      ERROR_CODES.INTERNAL_ERROR,
      'Internal server error',
      { details: String(error) }
    );
  }
}

// ============================================================================
// Result Formatting
// ============================================================================

function formatSearchResults(results: any[], query: string): string {
  if (!results || results.length === 0) {
    return `No results found for query: "${query}"`;
  }

  let output = `Found ${results.length} relevant result${results.length > 1 ? 's' : ''} for: "${query}"\n\n`;

  results.forEach((result, index) => {
    const docName = result.metadata?.document_name || 'Unknown Document';
    const projectName = result.metadata?.project_name || '';
    const similarity = Math.round((result.similarity || 0) * 100);
    const content = result.content || '';

    output += `**${index + 1}. ${docName}**`;
    if (projectName) {
      output += ` (Project: ${projectName})`;
    }
    output += ` - Relevance: ${similarity}%\n`;
    output += `${content}\n\n`;
  });

  return output.trim();
}

// ============================================================================
// Main GET Handler - MCP Streamable HTTP Transport Support
// ============================================================================

export async function GET(request: NextRequest) {
  const acceptHeader = request.headers.get('accept') || '';

  // MCP Streamable HTTP spec: If client requests SSE stream, we don't support it
  if (acceptHeader.includes('text/event-stream')) {
    return new NextResponse(null, {
      status: 405,
      statusText: 'Method Not Allowed',
      headers: {
        'Allow': 'POST',
        'Content-Type': 'text/plain',
      },
    });
  }

  // For regular GET requests, return server capabilities info (useful for debugging)
  return NextResponse.json({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    protocol: MCP_VERSION,
    transport: 'streamable-http',
    capabilities: {
      methods: ['POST'],
      sse_streaming: false,
    },
    endpoints: {
      jsonrpc: 'POST to this endpoint',
    },
  });
}

// ============================================================================
// Main POST Handler
// ============================================================================

export async function POST(request: NextRequest) {
  try {
    // Step 1: Parse JSON-RPC request
    let jsonRpcRequest: JsonRpcRequest;
    try {
      jsonRpcRequest = await request.json();
    } catch (parseError) {
      console.error('[MCP] JSON parse error:', parseError);
      return NextResponse.json(
        jsonRpcError(null, ERROR_CODES.PARSE_ERROR, 'Invalid JSON', {
          details: String(parseError),
        }),
        { status: 400 }
      );
    }

    // Step 2: Validate JSON-RPC format
    if (jsonRpcRequest.jsonrpc !== '2.0') {
      return NextResponse.json(
        jsonRpcError(
          jsonRpcRequest.id ?? null,
          ERROR_CODES.INVALID_REQUEST,
          'Invalid JSON-RPC version',
          { expected: '2.0', received: jsonRpcRequest.jsonrpc }
        ),
        { status: 400 }
      );
    }

    if (!jsonRpcRequest.method || typeof jsonRpcRequest.method !== 'string') {
      return NextResponse.json(
        jsonRpcError(
          jsonRpcRequest.id ?? null,
          ERROR_CODES.INVALID_REQUEST,
          'Missing or invalid method',
          { received: typeof jsonRpcRequest.method }
        ),
        { status: 400 }
      );
    }

    const { id, method, params } = jsonRpcRequest;

    console.log('[MCP] Request:', { method, id });

    // Step 3: Validate OAuth token (except for initialize which might not have it)
    let userId: string | undefined;
    let oauthToken: string | undefined;

    if (method !== 'initialize') {
      const authHeader = request.headers.get('authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return NextResponse.json(
          jsonRpcError(id ?? null, ERROR_CODES.INTERNAL_ERROR, 'Unauthorized', {
            reason: 'Missing or invalid Authorization header',
          }),
          {
            status: 401,
            headers: {
              'WWW-Authenticate': 'Bearer realm="RAGBox MCP", charset="UTF-8"',
            },
          }
        );
      }

      oauthToken = authHeader.substring(7).trim();
      const validation = await validateOAuthToken(oauthToken);

      if (!validation.isValid) {
        console.error('[MCP] OAuth validation failed:', validation.error);
        return NextResponse.json(
          jsonRpcError(id ?? null, ERROR_CODES.INTERNAL_ERROR, 'Unauthorized', {
            reason: validation.error || 'Invalid or expired OAuth token',
          }),
          {
            status: 401,
            headers: {
              'WWW-Authenticate': 'Bearer realm="RAGBox MCP", charset="UTF-8"',
            },
          }
        );
      }

      userId = validation.userId;
      console.log('[MCP] Authenticated user:', userId);
    }

    // Step 4: Route to appropriate handler
    switch (method) {
      case 'initialize':
        return NextResponse.json(handleInitialize(id ?? null));

      case 'tools/list':
        return NextResponse.json(handleToolsList(id ?? null));

      case 'tools/call':
        if (!userId || !oauthToken) {
          return NextResponse.json(
            jsonRpcError(id ?? null, ERROR_CODES.INTERNAL_ERROR, 'Unauthorized'),
            { status: 401 }
          );
        }
        const response = await handleToolsCall(id ?? null, params, userId, oauthToken, request);
        return NextResponse.json(response);

      case 'initialized':
        // This is a notification (no response expected)
        console.log('[MCP] Client sent initialized notification');
        return new NextResponse(null, { status: 204 });

      default:
        return NextResponse.json(
          jsonRpcError(id ?? null, ERROR_CODES.METHOD_NOT_FOUND, `Method not found: ${method}`, {
            available: ['initialize', 'tools/list', 'tools/call'],
          }),
          { status: 404 }
        );
    }
  } catch (error) {
    console.error('[MCP] Unhandled error:', error);
    return NextResponse.json(
      jsonRpcError(null, ERROR_CODES.INTERNAL_ERROR, 'Internal server error', {
        details: String(error),
      }),
      { status: 500 }
    );
  }
}
