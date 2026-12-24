import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  validateWebhookSignature,
  parseWebhookPayload,
  isSubscriptionEvent,
  type FastSpringWebhookPayload,
  type SubscriptionDetails,
} from '@/lib/fastspring/webhook-validation';
import { fastspringFetch } from '@/lib/fastspring/client';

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

    const rawBody = await request.text();
    const signature = request.headers.get('x-fs-signature') || '';

    const isValid = await validateWebhookSignature(rawBody, signature);

    if (!isValid) {
      console.error('[Webhook] Invalid signature');
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    const payload = parseWebhookPayload(rawBody);

    for (const event of payload.events) {
      const eventType = event.type;

      if (!isSubscriptionEvent(eventType)) {
        console.log(`[Webhook] Ignoring non-subscription event: ${eventType}`);
        continue;
      }

      const eventId = `${eventType}_${event.id}_${event.created}`;

      const { data: existingEvent } = await supabaseAdmin
        .from('webhook_events')
        .select('id')
        .eq('fastspring_event_id', eventId)
        .single();

      if (existingEvent) {
        console.log(`[Webhook] Duplicate event detected: ${eventId}`);
        continue;
      }

      await supabaseAdmin.from('webhook_events').insert({
        fastspring_event_id: eventId,
        event_name: eventType,
        payload: event,
        processed: false,
      });

      try {
        await processWebhookEvent(event);

        await supabaseAdmin
          .from('webhook_events')
          .update({
            processed: true,
            processed_at: new Date().toISOString(),
          })
          .eq('fastspring_event_id', eventId);

        console.log(`[Webhook] Successfully processed event: ${eventType}`);
      } catch (processingError) {
        console.error('[Webhook] Error processing event:', processingError);

        await supabaseAdmin
          .from('webhook_events')
          .update({
            processed: false,
            processing_error:
              processingError instanceof Error
                ? processingError.message
                : 'Unknown error',
          })
          .eq('fastspring_event_id', eventId);
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[Webhook] Fatal error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

async function processWebhookEvent(event: FastSpringWebhookPayload['events'][0]) {
  const eventType = event.type;
  const subscriptionId = event.data.subscription;
  const accountId = event.data.account;

  if (!subscriptionId) {
    console.error('[Webhook] Missing subscription ID in event');
    throw new Error('Missing subscription ID');
  }

  const subscriptionDetails = await fastspringFetch<SubscriptionDetails>(
    `/subscriptions/${subscriptionId}`
  );

  const { data: accountDetails } = await fastspringFetch<{ contact: { email: string } }>(
    `/accounts/${accountId}`
  );

  const userEmail = accountDetails.contact.email;

  const { data: user } = await supabaseAdmin
    .from('auth.users')
    .select('id')
    .eq('email', userEmail)
    .single();

  if (!user) {
    console.error(`[Webhook] User not found for email: ${userEmail}`);
    throw new Error(`User not found: ${userEmail}`);
  }

  const userId = user.id;

  const { data: plan } = await supabaseAdmin
    .from('subscription_plans')
    .select('id')
    .eq('fastspring_product_path', subscriptionDetails.product)
    .single();

  if (!plan) {
    console.error(
      `[Webhook] Plan not found for product: ${subscriptionDetails.product}`
    );
    throw new Error(`Plan not found for product: ${subscriptionDetails.product}`);
  }

  const subscriptionData = {
    user_id: userId,
    plan_id: plan.id,
    fastspring_subscription_id: subscriptionId,
    fastspring_account_id: accountId,
    status: mapFastSpringStatus(subscriptionDetails.state),
    billing_email: userEmail,
    billing_name: null,
    renews_at: subscriptionDetails.next
      ? new Date(subscriptionDetails.next * 1000).toISOString()
      : null,
    ends_at: subscriptionDetails.end
      ? new Date(subscriptionDetails.end * 1000).toISOString()
      : null,
    trial_ends_at: null,
    updated_at: new Date().toISOString(),
  };

  const { data: existingSubscription } = await supabaseAdmin
    .from('subscriptions')
    .select('id')
    .eq('user_id', userId)
    .single();

  if (existingSubscription) {
    await supabaseAdmin
      .from('subscriptions')
      .update(subscriptionData)
      .eq('user_id', userId);

    console.log(`[Webhook] Updated subscription for user: ${userId}`);
  } else {
    await supabaseAdmin.from('subscriptions').insert(subscriptionData);

    console.log(`[Webhook] Created subscription for user: ${userId}`);
  }

  if (eventType === 'subscription.activated') {
    console.log(`[Webhook] New subscription activated for ${userEmail}`);
  } else if (eventType === 'subscription.canceled') {
    console.log(`[Webhook] Subscription canceled for ${userEmail}`);
  } else if (eventType === 'subscription.deactivated') {
    await supabaseAdmin
      .from('subscriptions')
      .update({ status: 'expired' })
      .eq('user_id', userId);

    console.log(`[Webhook] Subscription deactivated for ${userEmail}`);
  } else if (eventType === 'subscription.charge.failed') {
    console.warn(`[Webhook] Payment failed for ${userEmail}`);
  }
}

function mapFastSpringStatus(
  fsState: string
):
  | 'free'
  | 'on_trial'
  | 'active'
  | 'paused'
  | 'past_due'
  | 'unpaid'
  | 'cancelled'
  | 'expired' {
  const statusMap: Record<string, ReturnType<typeof mapFastSpringStatus>> = {
    active: 'active',
    trial: 'on_trial',
    canceled: 'cancelled',
    deactivated: 'expired',
    overdue: 'past_due',
  };

  return statusMap[fsState.toLowerCase()] || 'free';
}

export async function GET() {
  return NextResponse.json({
    service: 'FastSpring Webhook Handler',
    methods: ['POST'],
    description: 'Endpoint for processing FastSpring subscription webhooks',
    security: 'HMAC-SHA256 signature validation required',
  });
}
