"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, AlertCircle, CheckCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatPlanPrice } from "@/lib/format-price";

type PlanDetails = {
  name: string;
  price_monthly: number;
  currency: string;
  slug: string;
};

export default function CheckoutPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planSlug = searchParams.get('plan');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [planDetails, setPlanDetails] = useState<PlanDetails | null>(null);

  useEffect(() => {
    const initiateCheckout = async () => {
      if (!planSlug) {
        setError('No plan selected. Please choose a subscription plan.');
        setLoading(false);
        return;
      }

      if (!['professional', 'team'].includes(planSlug)) {
        setError('Invalid plan selected. Please choose a valid subscription plan.');
        setLoading(false);
        return;
      }

      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
          router.push(`/login?return_to=/app/checkout?plan=${planSlug}`);
          return;
        }

        const { data: plan, error: planError } = await supabase
          .from('subscription_plans')
          .select('name, slug, price_monthly, currency')
          .eq('slug', planSlug)
          .eq('is_active', true)
          .single();

        if (planError || !plan) {
          setError('Plan not found. Please choose a valid subscription plan.');
          setLoading(false);
          return;
        }

        setPlanDetails(plan);

        // Use Stripe checkout if environment variable is set, otherwise use FastSpring
        const checkoutEndpoint = process.env.NEXT_PUBLIC_USE_STRIPE === 'true'
          ? '/api/checkout/stripe'
          : '/api/checkout/create';

        const response = await fetch(checkoutEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ planSlug }),
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          setError(result.error || 'Failed to create checkout session. Please try again.');
          setLoading(false);
          return;
        }

        if (result.data?.checkoutUrl) {
          window.location.href = result.data.checkoutUrl;
        } else {
          setError('Invalid checkout response. Please try again.');
          setLoading(false);
        }
      } catch (err) {
        console.error('Checkout error:', err);
        setError('An unexpected error occurred. Please try again.');
        setLoading(false);
      }
    };

    initiateCheckout();
  }, [planSlug, router]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    window.location.reload();
  };

  const handleBackToPricing = () => {
    router.push('/#pricing');
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md space-y-6 p-8">
        {loading && !error && (
          <>
            <div className="flex justify-center">
              <Loader2 className="h-16 w-16 animate-spin text-[var(--accent-text)]" strokeWidth={1.6} />
            </div>
            <div className="space-y-3 text-center">
              <h1 className="t-h3 font-semibold leading-[30px] tracking-[-.012em]">
                Redirecting to checkout
              </h1>
              {planDetails && (
                <>
                  <p className="t-body-s leading-[24px] text-[var(--ink-2)]">
                    {planDetails.name} Plan
                  </p>
                  <p className="font-display t-h2 font-semibold leading-[36px] tabular-nums text-[var(--ink)]">
                    {formatPlanPrice(planDetails.price_monthly, planDetails.currency)}
                    <span className="t-body-s font-normal leading-[24px] text-[var(--ink-3)]">/month</span>
                  </p>
                </>
              )}
              <p className="t-small leading-[22px] text-[var(--ink-2)]">
                Redirecting to the secure payment page.
              </p>
            </div>
          </>
        )}

        {error && (
          <>
            <div className="flex justify-center">
              <AlertCircle className="h-16 w-16 text-[var(--danger)]" strokeWidth={1.6} />
            </div>
            <div className="space-y-4 text-center">
              <h1 className="t-h3 font-semibold leading-[30px] tracking-[-.012em]">
                Checkout Error
              </h1>
              <p className="t-body-s leading-[24px] text-[var(--ink-2)]">{error}</p>
              <div className="flex flex-col gap-3">
                <Button onClick={handleRetry} className="w-full">
                  Try Again
                </Button>
                <Button onClick={handleBackToPricing} variant="outline" className="w-full">
                  Back to Pricing
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
