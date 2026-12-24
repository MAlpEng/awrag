"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, CheckCircle2, Clock, XCircle } from "lucide-react";

type PageState = "loading" | "success" | "processing" | "error";

interface Subscription {
  id: string;
  status: string;
  renews_at: string;
  plan: {
    name: string;
    slug: string;
    price_monthly: number;
  };
}

export default function CheckoutSuccessPage() {
  const [pageState, setPageState] = useState<PageState>("loading");
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const router = useRouter();
  const supabase = createClient();

  const MAX_AUTO_REFRESH = 10;
  const REFRESH_INTERVAL = 3000;

  const fetchSubscription = async () => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();

      if (authError || !user) {
        router.push("/login");
        return;
      }

      const { data, error } = await supabase
        .from("subscriptions")
        .select(`
          *,
          plan:subscription_plans(name, slug, price_monthly)
        `)
        .eq("user_id", user.id)
        .single();

      if (error) {
        if (error.code === "PGRST116") {
          setPageState("processing");
        } else {
          console.error("Error fetching subscription:", error);
          setPageState("error");
        }
        return;
      }

      if (data && data.status === "active") {
        setSubscription(data as Subscription);
        setPageState("success");
      } else {
        setPageState("processing");
      }
    } catch (err) {
      console.error("Unexpected error:", err);
      setPageState("error");
    }
  };

  useEffect(() => {
    fetchSubscription();
  }, []);

  useEffect(() => {
    if (pageState === "processing" && refreshCount < MAX_AUTO_REFRESH) {
      const timer = setTimeout(() => {
        setRefreshCount((prev) => prev + 1);
        fetchSubscription();
      }, REFRESH_INTERVAL);

      return () => clearTimeout(timer);
    }
  }, [pageState, refreshCount]);

  const handleRefresh = () => {
    setPageState("loading");
    setRefreshCount(0);
    fetchSubscription();
  };

  const handleGoToDashboard = () => {
    router.push("/app/dashboard");
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  if (pageState === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="mx-4 w-full max-w-md">
          <CardContent className="flex flex-col items-center justify-center py-12 pt-6">
            <Loader2 className="mb-4 h-12 w-12 animate-spin text-[var(--accent-text)]" strokeWidth={1.6} />
            <p className="t-body-s leading-[24px] text-[var(--ink-2)]">Checking your subscription status</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (pageState === "success" && subscription) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="mx-4 w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mb-4 flex justify-center">
              <CheckCircle2 className="h-16 w-16 text-[var(--success)]" strokeWidth={1.6} />
            </div>
            <CardTitle>Welcome to {subscription.plan.name}</CardTitle>
            <CardDescription>Your subscription is now active.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 rounded-block border border-[var(--card-hair)] bg-[var(--tile)] p-4">
              <div className="flex justify-between">
                <span className="t-caption leading-[20px] font-medium text-[var(--ink-3)]">Plan</span>
                <span className="t-caption leading-[20px] font-semibold text-[var(--ink)]">{subscription.plan.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="t-caption leading-[20px] font-medium text-[var(--ink-3)]">Price</span>
                <span className="t-mono leading-[20px] font-semibold tabular-nums text-[var(--ink)]">
                  ${subscription.plan.price_monthly} per month
                </span>
              </div>
              <div className="flex justify-between">
                <span className="t-caption leading-[20px] font-medium text-[var(--ink-3)]">Status</span>
                <span className="t-caption leading-[20px] font-semibold capitalize text-[var(--success-text)]">
                  {subscription.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="t-caption leading-[20px] font-medium text-[var(--ink-3)]">Next billing</span>
                <span className="t-mono leading-[20px] font-semibold tabular-nums text-[var(--ink)]">
                  {formatDate(subscription.renews_at)}
                </span>
              </div>
            </div>
            <Button onClick={handleGoToDashboard} className="w-full" size="lg">
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (pageState === "processing") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="mx-4 w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mb-4 flex justify-center">
              <Clock className="h-16 w-16 text-[var(--warning)]" strokeWidth={1.6} />
            </div>
            <CardTitle>Processing your subscription</CardTitle>
            <CardDescription>
              Payment received. The subscription is being activated now.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-center t-small leading-[22px] text-[var(--ink-2)]">
              This usually takes a few seconds.
            </p>
            <Button onClick={handleRefresh} variant="outline" className="w-full" size="lg">
              Refresh Status
            </Button>
            <p className="text-center t-caption leading-[20px] text-[var(--ink-3)]">
              If this takes more than 2 minutes, please contact support.
            </p>
            {refreshCount > 0 && (
              <p className="text-center t-mono leading-[20px] tabular-nums text-[var(--ink-3)]">
                Auto-refresh attempt: {refreshCount} of {MAX_AUTO_REFRESH}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (pageState === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Card className="mx-4 w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mb-4 flex justify-center">
              <XCircle className="h-16 w-16 text-[var(--danger)]" strokeWidth={1.6} />
            </div>
            <CardTitle>Subscription Not Found</CardTitle>
            <CardDescription>
              We could not find your subscription.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-block border border-[var(--card-hair)] bg-[var(--tile)] p-4">
              <p className="mb-2 t-caption leading-[20px] font-medium text-[var(--ink-2)]">This might be because</p>
              <ul className="list-disc list-inside space-y-1 t-caption leading-[20px] text-[var(--ink-3)]">
                <li>Payment is still processing</li>
                <li>Webhook has not been received yet</li>
              </ul>
            </div>
            <div className="space-y-2">
              <Button onClick={handleRefresh} variant="default" className="w-full" size="lg">
                Try Again
              </Button>
              <Button
                onClick={() => window.location.href = "mailto:support@awrag.io"}
                variant="outline"
                className="w-full"
                size="lg"
              >
                Contact Support
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return null;
}
