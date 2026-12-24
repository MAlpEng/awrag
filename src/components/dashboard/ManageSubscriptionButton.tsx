"use client";

import * as React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CreditCard, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface ManageSubscriptionButtonProps {
  hasStripeSubscription: boolean;
}

export function ManageSubscriptionButton({
  hasStripeSubscription,
}: ManageSubscriptionButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleManageSubscription = async () => {
    setLoading(true);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        window.location.href = "/login";
        return;
      }

      const response = await fetch("/api/portal", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          returnUrl: `${window.location.origin}/app/dashboard`,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        console.error("Failed to create portal session:", result.error);
        alert("Failed to open billing portal. Please try again.");
        setLoading(false);
        return;
      }

      if (result.data?.portalUrl) {
        window.location.href = result.data.portalUrl;
      } else {
        alert("Invalid portal response. Please try again.");
        setLoading(false);
      }
    } catch (error) {
      console.error("Portal error:", error);
      alert("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  if (!hasStripeSubscription) {
    return null;
  }

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={handleManageSubscription}
      disabled={loading}
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          Loading...
        </>
      ) : (
        <>
          <CreditCard className="w-4 h-4 mr-2" />
          Manage Subscription
        </>
      )}
    </Button>
  );
}
