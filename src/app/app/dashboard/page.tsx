import * as React from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MetricsCard } from "@/components/dashboard/MetricsCard";
import { UsageGaugeCard } from "@/components/dashboard/UsageGaugeCard";
import { ManageSubscriptionButton } from "@/components/dashboard/ManageSubscriptionButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDashboardMetrics } from "@/lib/services/dashboard-service";
import { formatBytes, formatSubscriptionStatus } from "@/lib/utils";
import { ArrowUpRight } from "lucide-react";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const metrics = await getDashboardMetrics(supabase, user.id);

  // Check if user has Stripe subscription
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("stripe_customer_id, status")
    .eq("user_id", user.id)
    .single();

  const hasStripeSubscription =
    !!subscription?.stripe_customer_id &&
    ["active", "on_trial", "past_due"].includes(subscription.status);

  return (
    <PageShell title="Dashboard" description="Overview of your awRAG account and usage">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <MetricsCard
            title="Total Projects"
            value={metrics.overview.totalProjects}
            iconName="folder"
            description="Active projects"
          />
          <MetricsCard
            title="Total Documents"
            value={metrics.overview.totalDocuments}
            iconName="file"
            description="Across all projects"
          />
          <MetricsCard
            title="Storage Used"
            value={formatBytes(metrics.overview.totalStorage)}
            iconName="storage"
            description="Total file size"
          />
          <MetricsCard
            title="Processed"
            value={
              metrics.overview.totalDocuments > 0
                ? `${Math.round((metrics.overview.processedDocuments / metrics.overview.totalDocuments) * 100)}%`
                : "0%"
            }
            iconName="check"
            description="Ready to search"
          />
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Plan Usage</CardTitle>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="secondary">
                    {metrics.subscription.plan?.name || "Free"}
                  </Badge>
                  <span className="t-caption leading-[20px] text-[var(--ink-3)]">
                    {formatSubscriptionStatus(metrics.subscription.status)}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                {metrics.subscription.status === "free" && (
                  <Button size="sm" asChild>
                    <a href="/app/checkout/confirm?plan=professional">
                      Upgrade Plan
                      <ArrowUpRight className="w-4 h-4 ml-1" />
                    </a>
                  </Button>
                )}
                <ManageSubscriptionButton hasStripeSubscription={hasStripeSubscription} />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 md:grid-cols-2">
              <UsageGaugeCard
                title="Documents"
                value={metrics.usage.documentsUsed}
                max={metrics.usage.documentsLimit}
                iconName="file"
                unit="documents used"
              />
              <UsageGaugeCard
                title="Searches This Month"
                value={metrics.usage.searchesUsed}
                max={metrics.usage.searchesLimit}
                iconName="search"
                unit="searches used"
              />
            </div>
          </CardContent>
        </Card>
    </PageShell>
  );
}
