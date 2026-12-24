import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

export type SubscriptionStatus =
  | 'free'
  | 'on_trial'
  | 'active'
  | 'paused'
  | 'past_due'
  | 'unpaid'
  | 'cancelled'
  | 'expired';

export type SubscriptionTier = 'free' | 'professional' | 'team';

export interface SubscriptionLimits {
  documents: number;
  searches_per_month: number;
  reranked_searches_per_month: number;
  document_mode_calls_per_month: number;
}

export interface UserSubscription {
  id: string;
  user_id: string;
  plan_id: string | null;
  status: SubscriptionStatus;
  billing_email: string | null;
  renews_at: string | null;
  ends_at: string | null;
  trial_ends_at: string | null;
  current_usage: {
    documents_used: number;
    searches_used: number;
    reranked_searches_used: number;
    document_mode_calls_used: number;
    period_start: string | null;
    period_end: string | null;
  };
  plan?: {
    slug: string;
    name: string;
    limits: SubscriptionLimits;
  };
}

export async function getUserSubscription(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<UserSubscription | null> {
  const { data: subscription, error } = await supabase
    .from('subscriptions')
    .select(
      `
      *,
      plan:subscription_plans(slug, name, limits)
    `
    )
    .eq('user_id', userId)
    .single();

  if (error || !subscription) {
    const freeSubscription: UserSubscription = {
      id: 'free',
      user_id: userId,
      plan_id: null,
      status: 'free',
      billing_email: null,
      renews_at: null,
      ends_at: null,
      trial_ends_at: null,
      current_usage: {
        documents_used: 0,
        searches_used: 0,
        reranked_searches_used: 0,
        document_mode_calls_used: 0,
        period_start: null,
        period_end: null,
      },
      plan: {
        slug: 'free',
        name: 'Free',
        limits: {
          documents: 50,
          searches_per_month: 100,
          reranked_searches_per_month: 10,
          document_mode_calls_per_month: 10,
        },
      },
    };

    return freeSubscription;
  }

  return subscription as unknown as UserSubscription;
}

export function isSubscriptionActive(subscription: UserSubscription): boolean {
  const activeStatuses: SubscriptionStatus[] = [
    'active',
    'on_trial',
    'past_due',
  ];

  return activeStatuses.includes(subscription.status);
}

export function canAccessFeature(
  subscription: UserSubscription,
  feature: keyof SubscriptionLimits,
  currentUsage: number
): boolean {
  if (!subscription.plan?.limits) {
    return false;
  }

  const limit = subscription.plan.limits[feature];

  return currentUsage < limit;
}

export function getUsagePercentage(
  subscription: UserSubscription,
  feature: keyof SubscriptionLimits
): number {
  if (!subscription.plan?.limits) {
    return 0;
  }

  const limit = subscription.plan.limits[feature];
  const used = subscription.current_usage[`${feature.replace('_per_month', '')}_used` as keyof typeof subscription.current_usage] as number;

  if (limit === 0) {
    return 0;
  }

  return Math.min((used / limit) * 100, 100);
}

export async function incrementUsage(
  supabase: SupabaseClient<Database>,
  userId: string,
  usageType: 'documents' | 'searches' | 'reranked_searches' | 'document_mode_calls',
  amount: number = 1
): Promise<boolean> {
  let { data: subscription } = await supabase
    .from('subscriptions')
    .select('current_usage')
    .eq('user_id', userId)
    .single();

  // Self-healing: Auto-create subscription if missing
  if (!subscription) {
    console.log(`[AUTO-CREATE] No subscription found for user ${userId}, creating free tier subscription...`);

    const { error: createError } = await supabase
      .from('subscriptions')
      .insert({
        user_id: userId,
        status: 'free',
        current_usage: {
          documents_used: 0,
          searches_used: 0,
          reranked_searches_used: 0,
          document_mode_calls_used: 0,
          period_start: null,
          period_end: null,
        },
      });

    if (createError) {
      console.error('[AUTO-CREATE] Failed to create subscription:', createError);
      return false;
    }

    // Fetch the newly created subscription
    const { data: newSubscription } = await supabase
      .from('subscriptions')
      .select('current_usage')
      .eq('user_id', userId)
      .single();

    if (!newSubscription) {
      console.error('[AUTO-CREATE] Failed to fetch newly created subscription');
      return false;
    }

    subscription = newSubscription;
    console.log(`[AUTO-CREATE] Successfully created subscription for user ${userId}`);
  }

  const currentUsage = subscription.current_usage as UserSubscription['current_usage'];
  const usageKey = `${usageType}_used` as keyof typeof currentUsage;

  const updatedUsage = {
    ...currentUsage,
    [usageKey]: ((currentUsage[usageKey] as number) || 0) + amount,
  };

  const { error } = await supabase
    .from('subscriptions')
    .update({ current_usage: updatedUsage })
    .eq('user_id', userId);

  if (error) {
    console.error('[INCREMENT] Failed to update usage:', error);
  }

  return !error;
}

export async function resetMonthlyUsage(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<boolean> {
  const now = new Date();
  const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString();

  const { error } = await supabase
    .from('subscriptions')
    .update({
      current_usage: {
        documents_used: 0,
        searches_used: 0,
        reranked_searches_used: 0,
        document_mode_calls_used: 0,
        period_start: periodStart,
        period_end: periodEnd,
      },
    })
    .eq('user_id', userId);

  return !error;
}

export function getSubscriptionTier(
  subscription: UserSubscription
): SubscriptionTier {
  if (!subscription.plan?.slug) {
    return 'free';
  }

  const slug = subscription.plan.slug.toLowerCase();

  if (slug.includes('professional') || slug.includes('pro')) {
    return 'professional';
  }

  if (slug.includes('team') || slug.includes('enterprise')) {
    return 'team';
  }

  return 'free';
}

export function formatSubscriptionStatus(status: SubscriptionStatus): string {
  const statusMap: Record<SubscriptionStatus, string> = {
    free: 'Free',
    on_trial: 'On Trial',
    active: 'Active',
    paused: 'Paused',
    past_due: 'Past Due',
    unpaid: 'Unpaid',
    cancelled: 'Cancelled',
    expired: 'Expired',
  };

  return statusMap[status] || status;
}
