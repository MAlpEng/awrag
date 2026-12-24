import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createOrGetAccount, createSession, FASTSPRING_CONFIG } from '@/lib/fastspring/client';

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { planSlug } = await request.json();

    if (!planSlug || typeof planSlug !== 'string') {
      return NextResponse.json(
        { error: 'Plan slug is required' },
        { status: 400 }
      );
    }

    const { data: plan, error: planError } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('slug', planSlug)
      .eq('is_active', true)
      .single();

    if (planError || !plan) {
      console.error('[Checkout] Plan not found:', planSlug);
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    }

    if (!plan.fastspring_product_path) {
      console.error('[Checkout] Plan missing FastSpring product path:', planSlug);
      return NextResponse.json(
        { error: 'Plan configuration error' },
        { status: 500 }
      );
    }

    console.log('[Checkout] Creating FastSpring checkout session:', {
      planSlug,
      productPath: plan.fastspring_product_path,
      userEmail: user.email,
    });

    const account = await createOrGetAccount(
      user.email || '',
      user.user_metadata?.first_name,
      user.user_metadata?.last_name
    );

    const session = await createSession({
      accountId: account.id,
      productPath: plan.fastspring_product_path,
    });

    if (!session?.url) {
      console.error('[Checkout] Missing checkout URL in response');
      return NextResponse.json(
        { error: 'Invalid checkout response' },
        { status: 500 }
      );
    }

    console.log('[Checkout] Checkout session created successfully');

    return NextResponse.json({
      success: true,
      data: {
        checkoutUrl: session.url,
        planName: plan.name,
        planPrice: plan.price_monthly,
      },
    });
  } catch (error) {
    console.error('[Checkout] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    service: 'FastSpring Checkout API',
    methods: ['POST'],
    description: 'Create checkout sessions for subscription plans',
    authentication: 'Required (Supabase Auth)',
    body: {
      planSlug: 'string (required) - Plan slug (free, professional, team)',
    },
  });
}
