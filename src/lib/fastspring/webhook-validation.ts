import { createHmac } from 'crypto';
import { FASTSPRING_CONFIG } from './client';

export async function validateWebhookSignature(
  payload: string,
  signature: string
): Promise<boolean> {
  if (!FASTSPRING_CONFIG.webhookSecret) {
    console.error('[Webhook Validation] Missing webhook secret');
    return false;
  }

  if (!signature) {
    console.error('[Webhook Validation] Missing signature header');
    return false;
  }

  try {
    const hmac = createHmac('sha256', FASTSPRING_CONFIG.webhookSecret);
    hmac.update(payload);
    const digest = hmac.digest('base64');

    const signatureBuffer = Buffer.from(signature);
    const digestBuffer = Buffer.from(digest);

    if (signatureBuffer.length !== digestBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(signatureBuffer, digestBuffer);
  } catch (error) {
    console.error('[Webhook Validation] Error validating signature:', error);
    return false;
  }
}

export type FastSpringWebhookEvent =
  | 'subscription.activated'
  | 'subscription.updated'
  | 'subscription.deactivated'
  | 'subscription.canceled'
  | 'subscription.uncanceled'
  | 'subscription.charge.completed'
  | 'subscription.charge.failed'
  | 'subscription.payment.reminder'
  | 'subscription.payment.overdue'
  | 'subscription.trial.reminder'
  | 'order.completed'
  | 'order.failed';

export interface FastSpringWebhookPayload {
  events: Array<{
    id: string;
    type: FastSpringWebhookEvent;
    created: number;
    data: {
      subscription?: string;
      account?: string;
      product?: string;
    };
  }>;
}

export interface SubscriptionDetails {
  id: string;
  subscription: string;
  account: string;
  product: string;
  state: string;
  currency: string;
  intervalUnit: string;
  intervalLength: number;
  quantity: number;
  price: number;
  priceTotal: number;
  begin: number;
  end?: number;
  canceledDate?: number;
  deactivationDate?: number;
  next: number;
  changed?: number;
  live: boolean;
}

export function parseWebhookPayload(
  rawPayload: string
): FastSpringWebhookPayload {
  try {
    return JSON.parse(rawPayload) as FastSpringWebhookPayload;
  } catch (error) {
    console.error('[Webhook Validation] Error parsing payload:', error);
    throw new Error('Invalid webhook payload format');
  }
}

export function isSubscriptionEvent(
  eventType: string
): eventType is FastSpringWebhookEvent {
  const subscriptionEvents: FastSpringWebhookEvent[] = [
    'subscription.activated',
    'subscription.updated',
    'subscription.deactivated',
    'subscription.canceled',
    'subscription.uncanceled',
    'subscription.charge.completed',
    'subscription.charge.failed',
    'subscription.payment.reminder',
    'subscription.payment.overdue',
    'subscription.trial.reminder',
    'order.completed',
    'order.failed',
  ];

  return subscriptionEvents.includes(eventType as FastSpringWebhookEvent);
}
