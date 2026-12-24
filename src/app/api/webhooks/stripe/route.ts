import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { constructStripeEvent, isRelevantEvent, mapStripeStatus } from '@/lib/stripe/webhook';

// Disable body parsing - we need raw body for signature validation
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // Get raw body and signature
    const rawBody = await request.text();
    const signature = request.headers.get('stripe-signature') || '';

    if (!signature) {
      console.error('[Stripe Webhook] Missing signature header');
      return NextResponse.json(
        { error: 'Missing signature' },
        { status: 400 }
      );
    }

    // Validate webhook signature
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error('[Stripe Webhook] STRIPE_WEBHOOK_SECRET not configured');
      return NextResponse.json(
        { error: 'Webhook not configured' },
        { status: 500 }
      );
    }

    let event: Stripe.Event;
    try {
      event = constructStripeEvent(rawBody, signature, webhookSecret);
    } catch (error) {
      console.error('[Stripe Webhook] Invalid signature:', error);
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    // Filter for relevant events only
    if (!isRelevantEvent(event.type)) {
      console.log(`[Stripe Webhook] Ignoring non-subscription event: ${event.type}`);
      return NextResponse.json({ received: true });
    }

    // Check idempotency - have we processed this event before?
    const { data: existingEvent } = await supabaseAdmin
      .from('webhook_events')
      .select('id')
      .eq('stripe_event_id', event.id)
      .single();

    if (existingEvent) {
      console.log(`[Stripe Webhook] Duplicate event detected: ${event.id}`);
      return NextResponse.json({ received: true });
    }

    // Store webhook event for idempotency
    await supabaseAdmin.from('webhook_events').insert({
      stripe_event_id: event.id,
      event_name: event.type,
      payload: event,
      processed: false,
    });

    // Process the event
    try {
      await processWebhookEvent(event, supabaseAdmin);

      // Mark as processed
      await supabaseAdmin
        .from('webhook_events')
        .update({
          processed: true,
          processed_at: new Date().toISOString(),
        })
        .eq('stripe_event_id', event.id);

      console.log(`[Stripe Webhook] Successfully processed event: ${event.type}`);
    } catch (processingError) {
      console.error('[Stripe Webhook] Error processing event:', processingError);

      // Store error but still return 200 to prevent Stripe retries
      await supabaseAdmin
        .from('webhook_events')
        .update({
          processed: false,
          processing_error:
            processingError instanceof Error
              ? processingError.message
              : 'Unknown error',
        })
        .eq('stripe_event_id', event.id);
    }

    // Always return 200 OK to prevent Stripe from retrying
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[Stripe Webhook] Fatal error:', error);
    // Still return 200 to prevent infinite retries
    return NextResponse.json({ received: true });
  }
}

async function processWebhookEvent(
  event: Stripe.Event,
  supabaseAdmin: ReturnType<typeof createClient>
) {
  const eventType = event.type;

  // Handle subscription lifecycle events
  if (
    eventType === 'customer.subscription.created' ||
    eventType === 'customer.subscription.updated' ||
    eventType === 'customer.subscription.deleted'
  ) {
    const subscription = event.data.object as Stripe.Subscription;
    await handleSubscriptionEvent(subscription, eventType, supabaseAdmin);
  }

  // Handle invoice payment events
  else if (eventType === 'invoice.payment_succeeded') {
    const invoice = event.data.object as Stripe.Invoice;
    await handlePaymentSucceeded(invoice, supabaseAdmin);
  } else if (eventType === 'invoice.payment_failed') {
    const invoice = event.data.object as Stripe.Invoice;
    await handlePaymentFailed(invoice, supabaseAdmin);
  }
}

async function handleSubscriptionEvent(
  subscription: Stripe.Subscription,
  eventType: string,
  supabaseAdmin: ReturnType<typeof createClient>
) {
  const stripeCustomerId = subscription.customer as string;
  const stripeSubscriptionId = subscription.id;

  // Find user by stripe_customer_id
  let userId: string | null = null;

  const { data: existingSubscription } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id')
    .eq('stripe_customer_id', stripeCustomerId)
    .single();

  if (existingSubscription) {
    userId = existingSubscription.user_id;
  } else {
    // Fallback: Find user by email from Stripe customer
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2024-12-18.acacia',
    });
    const customer = await stripe.customers.retrieve(stripeCustomerId);

    if (customer.deleted) {
      throw new Error(`Stripe customer ${stripeCustomerId} was deleted`);
    }

    const customerEmail = customer.email;
    if (!customerEmail) {
      throw new Error(`No email found for Stripe customer ${stripeCustomerId}`);
    }

    // Find user by email using Supabase Admin Auth API
    const { data: usersData, error: usersError } = await supabaseAdmin.auth.admin.listUsers();

    if (usersError) {
      throw new Error(`Failed to list users: ${usersError.message}`);
    }

    const user = usersData.users.find(u => u.email === customerEmail);

    if (!user) {
      throw new Error(`User not found for email: ${customerEmail}`);
    }

    userId = user.id;
  }

  // Get the Stripe Price ID from subscription
  const stripePriceId = subscription.items.data[0]?.price.id;
  if (!stripePriceId) {
    throw new Error(`No price ID found in subscription ${stripeSubscriptionId}`);
  }

  // Map price ID to plan
  const { data: plan, error: planError } = await supabaseAdmin
    .from('subscription_plans')
    .select('id')
    .eq('stripe_price_id', stripePriceId)
    .single();

  if (planError || !plan) {
    throw new Error(`Plan not found for Stripe price ID: ${stripePriceId}`);
  }

  // Get customer email for billing_email
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2024-12-18.acacia',
  });
  const customer = await stripe.customers.retrieve(stripeCustomerId);
  const billingEmail = customer.deleted ? null : customer.email;

  // Prepare subscription data
  const subscriptionData = {
    user_id: userId,
    plan_id: plan.id,
    stripe_customer_id: stripeCustomerId,
    stripe_subscription_id: stripeSubscriptionId,
    stripe_payment_method_id: subscription.default_payment_method as string | null,
    status: mapStripeStatus(subscription.status),
    billing_email: billingEmail,
    billing_name: null,
    renews_at: subscription.current_period_end
      ? new Date(subscription.current_period_end * 1000).toISOString()
      : null,
    ends_at:
      subscription.cancel_at
        ? new Date(subscription.cancel_at * 1000).toISOString()
        : null,
    trial_ends_at: subscription.trial_end
      ? new Date(subscription.trial_end * 1000).toISOString()
      : null,
    updated_at: new Date().toISOString(),
  };

  // Upsert subscription
  const { data: existing } = await supabaseAdmin
    .from('subscriptions')
    .select('id')
    .eq('user_id', userId)
    .single();

  if (existing) {
    await supabaseAdmin
      .from('subscriptions')
      .update(subscriptionData)
      .eq('user_id', userId);

    console.log(`[Stripe Webhook] Updated subscription for user: ${userId}`);
  } else {
    await supabaseAdmin.from('subscriptions').insert(subscriptionData);

    console.log(`[Stripe Webhook] Created subscription for user: ${userId}`);
  }

  // Log specific event types
  if (eventType === 'customer.subscription.created') {
    console.log(`[Stripe Webhook] New subscription activated for user ${userId}`);
  } else if (eventType === 'customer.subscription.deleted') {
    console.log(`[Stripe Webhook] Subscription cancelled for user ${userId}`);
  }
}

async function handlePaymentSucceeded(
  invoice: Stripe.Invoice,
  supabaseAdmin: ReturnType<typeof createClient>
) {
  const stripeCustomerId = invoice.customer as string;

  // Find subscription by customer ID
  const { data: subscription } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id, id')
    .eq('stripe_customer_id', stripeCustomerId)
    .single();

  if (!subscription) {
    console.warn(`[Stripe Webhook] No subscription found for customer: ${stripeCustomerId}`);
    return;
  }

  // Reset usage counters for new billing period
  const periodStart = invoice.period_start
    ? new Date(invoice.period_start * 1000).toISOString()
    : new Date().toISOString();

  const periodEnd = invoice.period_end
    ? new Date(invoice.period_end * 1000).toISOString()
    : null;

  await supabaseAdmin
    .from('subscriptions')
    .update({
      current_usage: {},
      period_start: periodStart,
      period_end: periodEnd,
      updated_at: new Date().toISOString(),
    })
    .eq('id', subscription.id);

  console.log(`[Stripe Webhook] Reset usage counters for user: ${subscription.user_id}`);
}

async function handlePaymentFailed(
  invoice: Stripe.Invoice,
  supabaseAdmin: ReturnType<typeof createClient>
) {
  const stripeCustomerId = invoice.customer as string;

  // Update subscription status to past_due
  const { data: subscription } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id')
    .eq('stripe_customer_id', stripeCustomerId)
    .single();

  if (!subscription) {
    console.warn(`[Stripe Webhook] No subscription found for customer: ${stripeCustomerId}`);
    return;
  }

  await supabaseAdmin
    .from('subscriptions')
    .update({
      status: 'past_due',
      updated_at: new Date().toISOString(),
    })
    .eq('stripe_customer_id', stripeCustomerId);

  console.warn(`[Stripe Webhook] Payment failed for user: ${subscription.user_id}`);
}

export async function GET() {
  return NextResponse.json({
    service: 'Stripe Webhook Handler',
    methods: ['POST'],
    description: 'Endpoint for processing Stripe subscription webhooks',
    security: 'Webhook signature validation required',
  });
}
