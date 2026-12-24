import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { unauthorizedResponse, errorResponse } from '@/lib/api-auth';
import { validateApiKeyFromDb } from '@/lib/api-keys';
import { validateOAuthToken } from '@/lib/auth/validateOAuthToken';
import { incrementUsage, getUserSubscription } from '@/lib/fastspring/subscription';
import type { Database } from '@/lib/supabase/types';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const generateRequestSchema = z.object({
  context: z.string().min(1).max(50000).describe('The selected context from chunks'),
  query: z.string().optional().describe('Optional user query for context'),
});

type GenerateRequest = z.infer<typeof generateRequestSchema>;

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(request: NextRequest) {
  try {
    // 1. Authentication
    const authHeader = request.headers.get('Authorization');
    if (!authHeader) {
      return unauthorizedResponse();
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const supabase = createClient<Database>(supabaseUrl, supabaseServiceKey);

    let userId: string | null = null;

    // Try API key auth first
    if (authHeader.startsWith('Bearer sk_')) {
      const apiKey = authHeader.replace('Bearer ', '');
      const validatedUserId = await validateApiKeyFromDb(supabase, apiKey);

      if (!validatedUserId) {
        return unauthorizedResponse();
      }
      userId = validatedUserId;
    }
    // Try OAuth token
    else if (authHeader.startsWith('Bearer ey')) {
      const token = authHeader.replace('Bearer ', '');
      const validatedUserId = await validateOAuthToken(supabase, token);

      if (!validatedUserId) {
        return unauthorizedResponse();
      }
      userId = validatedUserId;
    } else {
      return unauthorizedResponse();
    }

    // 2. Parse and validate request
    const body = await request.json();
    const validation = generateRequestSchema.safeParse(body);

    if (!validation.success) {
      return errorResponse('Invalid request body', validation.error.errors);
    }

    const { context, query } = validation.data;

    // 3. Get user subscription
    const subscription = await getUserSubscription(supabase, userId);

    if (!subscription) {
      return errorResponse('Subscription not found');
    }

    // 4. Check usage limits
    const limit = subscription.plan?.limits?.document_mode_calls_per_month || 10;
    const used = subscription.current_usage?.document_mode_calls_used || 0;

    if (used >= limit) {
      return NextResponse.json(
        {
          success: false,
          error: 'Document Mode limit reached',
          message: `You've used ${used}/${limit} Document Mode calls this month. Upgrade for more.`,
          limit_reached: true,
        },
        { status: 429, headers: corsHeaders }
      );
    }

    // 5. Increment usage
    await incrementUsage(supabase, userId, 'document_mode_calls', 1);

    // 6. Generate response (PLACEHOLDER - will be replaced with real LLM later)
    const generatedText = `📝 Document Mode (Preview)

${context}

—
This is a placeholder response. Real LLM generation will be integrated in Step 3.
When complete, this will contain coherent, professional text synthesized from your selected chunks.`;

    // 7. Return success response
    return NextResponse.json(
      {
        success: true,
        generated_text: generatedText,
        usage: {
          used: used + 1,
          limit: limit,
          remaining: limit - (used + 1),
        },
      },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error('[Generate API Error]:', error);
    return errorResponse('Internal server error');
  }
}
