import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createPortalSession } from '@/lib/stripe/client';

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

    // Fetch user's subscription
    const { data: subscription, error: subError } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .single();

    if (subError || !subscription) {
      console.error('[Portal] No subscription found for user:', user.id);
      return NextResponse.json(
        { error: 'No subscription found' },
        { status: 404 }
      );
    }

    if (!subscription.stripe_customer_id) {
      console.error('[Portal] User has no Stripe customer ID:', user.id);
      return NextResponse.json(
        { error: 'No Stripe subscription found - please subscribe via Stripe checkout' },
        { status: 400 }
      );
    }

    console.log('[Portal] Creating portal session for customer:', subscription.stripe_customer_id);

    // Get return URL from request or use default
    const { returnUrl } = await request.json().catch(() => ({}));
    const defaultReturnUrl = `${process.env.NEXT_PUBLIC_APP_URL}/app/dashboard`;

    const portalSession = await createPortalSession(
      subscription.stripe_customer_id,
      returnUrl || defaultReturnUrl
    );

    if (!portalSession?.url) {
      console.error('[Portal] Missing portal URL in response');
      return NextResponse.json(
        { error: 'Invalid portal response' },
        { status: 500 }
      );
    }

    console.log('[Portal] Portal session created successfully');

    return NextResponse.json({
      success: true,
      data: {
        portalUrl: portalSession.url,
      },
    });
  } catch (error) {
    console.error('[Portal] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    service: 'Stripe Customer Portal API',
    methods: ['POST'],
    description: 'Create Stripe Customer Portal sessions for subscription management',
    authentication: 'Required (Supabase Auth)',
    body: {
      returnUrl: 'string (optional) - URL to return to after portal session',
    },
  });
}
