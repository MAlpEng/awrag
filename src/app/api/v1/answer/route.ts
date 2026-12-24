/**
 * `POST /api/v1/answer` — Extension-Fassade der Antwort-Synthese.
 *
 * Vertrag unverändert zu `ragbox-extension-answer`: Body
 * `{query, context, docsOnly?, taskInstruction?, promptVariant?}`, Auth als
 * `Bearer <app-API-Key>` (oder OAuth-Token, wie bisher), SSE-Strom mit
 * `text_delta`-Deltas und `done`-Event (`sources[]`, `invalid_citations[]`,
 * `citation_count`). Nur diese Route trägt CORS, weil nur die Extension sie
 * cross-origin aufruft.
 *
 * `docsOnly` wird weiterhin nicht ausgewertet (alte Clients senden es), das Log
 * `docs_only_ignored` bleibt. `X-Accel-Buffering: no` ist Pflicht: nginx steht
 * davor und würde den Strom sonst puffern.
 */

import { NextRequest } from 'next/server';
import { answerStream, resolvePromptVariant, type AnswerRequest } from '@/lib/rag/answer';
import { validateApiKeyFromDb } from '@/lib/api-keys';
import { validateOAuthToken } from '@/lib/auth/validateOAuthToken';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const streamHeaders: Record<string, string> = {
  ...corsHeaders,
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
};

function errorResponse(status: number, errorType: string, message: string, details?: string) {
  return new Response(JSON.stringify({ success: false, error: errorType, message, details }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Alte Function akzeptierte `rbx_`-API-Keys und OAuth-Token; das bleibt so. */
async function authenticate(authHeader: string | null): Promise<string> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Missing or invalid Authorization header');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) throw new Error('Missing or invalid Authorization header');

  if (token.startsWith('rbx')) {
    const result = await validateApiKeyFromDb(token);
    if (!result.isValid || !result.userId) {
      throw new Error('Authentication failed: Invalid API key');
    }
    return result.userId;
  }

  const result = await validateOAuthToken(token);
  if (!result.isValid || !result.userId) {
    throw new Error('Authentication failed: Invalid OAuth token');
  }
  return result.userId;
}

export async function OPTIONS() {
  return new Response('ok', { headers: corsHeaders });
}

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    let userId: string;
    try {
      userId = await authenticate(authHeader);
      console.log('✅ Authentication successful', {
        auth_mode: authHeader?.includes('Bearer rbx') ? 'api_key' : 'jwt',
        user_id: userId.substring(0, 8) + '...',
      });
    } catch (error) {
      console.error('Authentication failed:', error);
      return errorResponse(401, 'AUTHENTICATION_FAILED', 'Authentication required', (error as Error).message);
    }

    let requestBody: AnswerRequest;
    try {
      requestBody = (await request.json()) as AnswerRequest;
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Request body must be valid JSON');
    }

    const { query, context, taskInstruction } = requestBody;
    const variant = resolvePromptVariant(requestBody.promptVariant);

    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return errorResponse(400, 'INVALID_QUERY', 'Query must be a non-empty string');
    }
    if (!context || typeof context !== 'string' || context.trim().length === 0) {
      return errorResponse(400, 'INVALID_CONTEXT', 'Context must be a non-empty string');
    }

    console.log('📝 Processing answer request:', {
      provider: process.env.AI_PROVIDER || 'anthropic',
      model: process.env.AI_MODEL_ID || '(unset)',
      user_id: userId.substring(0, 8) + '...',
      query_length: query.length,
      context_length: context.length,
      has_task_instruction: !!taskInstruction,
      prompt_variant: variant,
      // Alte Clients senden das Flag weiter; es wird bewusst nicht ausgewertet.
      docs_only_ignored: requestBody.docsOnly !== undefined,
    });

    let stream: ReadableStream<Uint8Array>;
    try {
      stream = await answerStream({
        query,
        context,
        taskInstruction,
        promptVariant: variant,
        label: 'answer',
        signal: request.signal,
      });
    } catch (error) {
      console.error('❌ AI service error:', error);
      return errorResponse(
        502,
        'AI_SERVICE_ERROR',
        `AI service error: ${(error as Error).message || 'Unknown error'}`
      );
    }

    return new Response(stream, { headers: streamHeaders });
  } catch (error: any) {
    console.error('❌ Unhandled error in /api/v1/answer:', error);
    return errorResponse(500, 'INTERNAL_ERROR', 'An unexpected error occurred', error?.message);
  }
}
