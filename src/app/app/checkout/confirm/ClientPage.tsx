"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatPlanPrice } from "@/lib/format-price";

type PlanConfig = {
  slug: string;
  name: string;
  features: string[];
  popular?: boolean;
};

/** Preis und Waehrung kommen aus subscription_plans, nicht aus dem Code. */
type PlanPrice = {
  name: string;
  price_monthly: number;
  currency: string;
};

const planConfigs: Record<string, PlanConfig> = {
  professional: {
    slug: "professional",
    name: "Pro",
    features: [
      "1,000 documents",
      "10,000 searches/month",
      "Browser extension (Chrome/Firefox)",
      "Full REST API & OAuth 2.0 access",
      "Access from ANY AI model",
      "MCP protocol support",
      "EU-only data storage infrastructure",
      "Priority support",
    ],
    popular: true,
  },
  team: {
    slug: "team",
    name: "Pro Plus",
    features: [
      "5,000 documents",
      "50,000 searches/month",
      "Browser extension (Chrome/Firefox)",
      "Full REST API & OAuth 2.0 access",
      "Access from ANY AI model",
      "MCP protocol support",
      "EU-only data storage infrastructure",
      "Priority support",
      "Advanced analytics",
    ],
  },
};

export default function CheckoutConfirmPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planSlug = searchParams.get('plan');

  const [loading, setLoading] = useState(true);
  const [processingCheckout, setProcessingCheckout] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasActiveSubscription, setHasActiveSubscription] = useState(false);
  const [existingPlan, setExistingPlan] = useState<string | null>(null);
  const [planPrice, setPlanPrice] = useState<PlanPrice | null>(null);

  useEffect(() => {
    const checkSubscription = async () => {
      if (!planSlug || !['professional', 'team'].includes(planSlug)) {
        setError('Invalid plan selected. Please choose a valid subscription plan.');
        setLoading(false);
        return;
      }

      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
          router.push(`/login?return_to=/app/checkout/confirm?plan=${planSlug}`);
          return;
        }

        const { data: subscription, error: subError } = await supabase
          .from('subscriptions')
          .select('status, plan_id, subscription_plans(name)')
          .eq('user_id', user.id)
          .maybeSingle();

        if (subError) {
          console.error('Subscription check error:', subError);
        }

        if (subscription?.status === 'active') {
          setHasActiveSubscription(true);
          setExistingPlan(subscription.subscription_plans?.name || 'Unknown');
        }

        const { data: planRow } = await supabase
          .from('subscription_plans')
          .select('name, price_monthly, currency')
          .eq('slug', planSlug)
          .eq('is_active', true)
          .maybeSingle();

        if (planRow) {
          setPlanPrice(planRow);
        }

        setLoading(false);
      } catch (err) {
        console.error('Subscription check error:', err);
        setError('Failed to verify subscription status. Please try again.');
        setLoading(false);
      }
    };

    checkSubscription();
  }, [planSlug, router]);

  const handleContinueToPayment = async () => {
    setProcessingCheckout(true);
    setError(null);

    try {
      router.push(`/app/checkout?plan=${planSlug}`);
    } catch (err) {
      console.error('Checkout navigation error:', err);
      setError('Failed to navigate to checkout. Please try again.');
      setProcessingCheckout(false);
    }
  };

  const handleBackToPricing = () => {
    router.push('/#pricing');
  };

  const handleGoToDashboard = () => {
    router.push('/app/dashboard');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-2xl p-8">
          <div className="flex justify-center">
            <Loader2 className="h-12 w-12 animate-spin text-[var(--accent-text)]" strokeWidth={1.6} />
          </div>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-2xl space-y-6 p-8">
          <div className="flex justify-center">
            <AlertCircle className="h-16 w-16 text-[var(--danger)]" strokeWidth={1.6} />
          </div>
          <div className="space-y-4 text-center">
            <h1 className="t-h3 font-semibold leading-[30px] tracking-[-.012em]">Error</h1>
            <p className="t-body-s leading-[24px] text-[var(--ink-2)]">{error}</p>
            <div className="flex flex-col gap-3">
              <Button onClick={handleBackToPricing} className="w-full">
                Back to Pricing
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (hasActiveSubscription) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-2xl space-y-6 p-8">
          <div className="space-y-4 text-center">
            <h1 className="t-h2 font-semibold leading-[34px] tracking-[-.014em]">
              You already have an active subscription
            </h1>
            <p className="t-body-s leading-[24px] text-[var(--ink-2)]">
              Your current plan: <span className="font-semibold text-[var(--accent-text)]">{existingPlan}</span>
            </p>
            <p className="t-body-s leading-[24px] text-[var(--ink-2)]">
              To upgrade or change your plan, please visit your dashboard and manage your subscription.
            </p>
            <div className="flex flex-col gap-3 pt-4">
              <Button onClick={handleGoToDashboard} className="w-full">
                Go to Dashboard
              </Button>
              <Button onClick={handleBackToPricing} variant="outline" className="w-full">
                View Pricing
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const selectedPlan = planConfigs[planSlug!];

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-2xl space-y-8 p-8">
        <div className="flex items-center justify-between">
          <h1 className="t-h2 font-semibold leading-[34px] tracking-[-.014em]">Confirm your plan</h1>
          {selectedPlan.popular && (
            <Badge className="border border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              Recommended
            </Badge>
          )}
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <h2 className="font-display t-h3 font-semibold leading-[30px] tracking-[-.012em]">
              {planPrice?.name ?? selectedPlan.name} Plan
            </h2>
            {planPrice && (
              <div className="flex items-baseline gap-2">
                <span className="font-display t-h1 font-semibold leading-[46px] tabular-nums tracking-[-.02em] text-[var(--ink)]">
                  {formatPlanPrice(planPrice.price_monthly, planPrice.currency)}
                </span>
                <span className="t-small text-[var(--ink-3)]">/month</span>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-4">
            <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">What is included</h3>
            <ul className="space-y-3">
              {selectedPlan.features.map((feature, index) => (
                <li key={index} className="flex items-start gap-3">
                  <Check className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--ink-2)]" strokeWidth={1.8} />
                  <span className="t-body-s leading-[24px] text-[var(--ink-2)]">{feature}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-[var(--card-hair)] pb-2 pt-4">
            <p className="text-center t-caption leading-[20px] text-[var(--ink-3)]">
              SOC 2 controls. EU data residency.
            </p>
          </div>

          <div className="space-y-3 pt-4">
            <Button
              onClick={handleContinueToPayment}
              disabled={processingCheckout}
              className="w-full py-3 t-body"
            >
              {processingCheckout ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.8} />
                  Redirecting to payment
                </>
              ) : (
                'Continue to Payment'
              )}
            </Button>

            <Button
              onClick={handleBackToPricing}
              variant="outline"
              disabled={processingCheckout}
              className="w-full"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
              Choose a Different Plan
            </Button>
          </div>

          <p className="pt-2 text-center t-caption leading-[20px] text-[var(--ink-3)]">
            You are redirected to our payment partner to complete the purchase.
            <br />
            Cancel at any time from your dashboard.
          </p>
        </div>
      </Card>
    </div>
  );
}
