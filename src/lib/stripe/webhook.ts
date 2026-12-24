import Stripe from 'stripe';
import { getStripeInstance } from './client';

/**
 * Subscription event types we care about
 */
const RELEVANT_EVENTS = new Set([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.payment_succeeded',
  'invoice.payment_failed',
]);

/**
 * Construct and validate Stripe webhook event from raw body and signature
 * @param rawBody - Raw request body (not parsed JSON)
 * @param signature - Stripe signature from x-stripe-signature header
 * @param secret - Webhook signing secret from Stripe Dashboard
 * @returns Validated Stripe event object
 * @throws Error if signature validation fails
 */
export function constructStripeEvent(
  rawBody: string | Buffer,
  signature: string,
  secret: string
): Stripe.Event {
  const stripe = getStripeInstance();

  try {
    const event = stripe.webhooks.constructEvent(rawBody, signature, secret);
    return event;
  } catch (error) {
    console.error('[Stripe Webhook] Signature validation failed:', error);
    throw new Error('Invalid webhook signature');
  }
}

/**
 * Check if event type is subscription-related and should be processed
 * @param eventType - Stripe event type (e.g., 'customer.subscription.created')
 * @returns True if event should be processed
 */
export function isRelevantEvent(eventType: string): boolean {
  return RELEVANT_EVENTS.has(eventType);
}

/**
 * Map Stripe subscription status to internal subscription status enum
 * @param stripeStatus - Stripe subscription status
 * @returns Internal status enum value
 */
export function mapStripeStatus(
  stripeStatus: Stripe.Subscription.Status
): 'free' | 'on_trial' | 'active' | 'paused' | 'past_due' | 'unpaid' | 'cancelled' | 'expired' {
  const statusMap: Record<string, ReturnType<typeof mapStripeStatus>> = {
    active: 'active',
    trialing: 'on_trial',
    past_due: 'past_due',
    canceled: 'cancelled',
    unpaid: 'unpaid',
    incomplete: 'expired',
    incomplete_expired: 'expired',
    paused: 'paused',
  };

  return statusMap[stripeStatus] || 'free';
}
