import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  createOrRetrieveCustomer,
  createCheckoutSession,
} from '@/lib/stripe/client';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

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
      console.error('[Stripe Checkout] Plan not found:', planSlug);
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    }

    if (!plan.stripe_price_id) {
      console.error('[Stripe Checkout] Plan missing Stripe price ID:', planSlug);
      return NextResponse.json(
        { error: 'Plan configuration error - missing Stripe price ID' },
        { status: 500 }
      );
    }

    console.log('[Stripe Checkout] Creating checkout session:', {
      planSlug,
      priceId: plan.stripe_price_id,
      userEmail: user.email,
    });

    const userName = [
      user.user_metadata?.first_name,
      user.user_metadata?.last_name,
    ]
      .filter(Boolean)
      .join(' ') || undefined;

    const customer = await createOrRetrieveCustomer(
      user.email || '',
      userName
    );

    const session = await createCheckoutSession(
      customer.id,
      plan.stripe_price_id,
      {
        planSlug,
        userId: user.id,
      }
    );

    if (!session?.url) {
      console.error('[Stripe Checkout] Missing checkout URL in response');
      return NextResponse.json(
        { error: 'Invalid checkout response' },
        { status: 500 }
      );
    }

    console.log('[Stripe Checkout] Checkout session created successfully');

    return NextResponse.json({
      success: true,
      data: {
        checkoutUrl: session.url,
        planName: plan.name,
        planPrice: plan.price_monthly,
      },
    });
  } catch (error) {
    console.error('[Stripe Checkout] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    service: 'Stripe Checkout API',
    methods: ['POST'],
    description: 'Create Stripe checkout sessions for subscription plans',
    authentication: 'Required (Supabase Auth)',
    body: {
      planSlug: 'string (required) - Plan slug (professional, team)',
    },
  });
}
