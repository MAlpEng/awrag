"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { User as UserIcon, Mail, Calendar, Pencil, Check, X, Loader2, CreditCard, ArrowUpRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import { ManageSubscriptionButton } from "@/components/dashboard/ManageSubscriptionButton";
import { formatSubscriptionStatus } from "@/lib/utils";

type SubscriptionStatus = "free" | "on_trial" | "active" | "paused" | "past_due" | "unpaid" | "cancelled" | "expired";

interface SubscriptionData {
  planName: string;
  status: SubscriptionStatus;
  stripeCustomerId: string | null;
}

// 2.4: Formularlabel 13/20 in --ink-2, Titel Case (2.6) — kein Versal-Mikrolabel mehr.
const fieldLabel = "mb-1.5 block t-caption leading-[20px] font-medium text-[var(--ink-2)]";
const metaLabel = "mb-1.5 t-caption leading-[20px] font-medium text-[var(--ink-2)]";

export default function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [origFirstName, setOrigFirstName] = useState("");
  const [origLastName, setOrigLastName] = useState("");

  const [subscription, setSubscription] = useState<SubscriptionData>({
    planName: "Free",
    status: "free",
    stripeCustomerId: null,
  });

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUser(user);
        const fn = (user.user_metadata?.first_name as string) || "";
        const ln = (user.user_metadata?.last_name as string) || "";
        setFirstName(fn);
        setLastName(ln);
        setOrigFirstName(fn);
        setOrigLastName(ln);

        const { data: sub } = await supabase
          .from("subscriptions")
          .select("status, plan:subscription_plans(name)")
          .eq("user_id", user.id)
          .single();

        const { data: stripeData } = await supabase
          .from("subscriptions")
          .select("*" as any)
          .eq("user_id", user.id)
          .single();

        if (sub) {
          const sRaw = stripeData as Record<string, unknown> | null;
          setSubscription({
            planName: ((sub as any).plan?.name as string) || "Free",
            status: sub.status as SubscriptionStatus,
            stripeCustomerId: (sRaw?.stripe_customer_id as string) || null,
          });
        }
      }
      setLoading(false);
    })();
  }, []);

  const handleSave = async () => {
    if (!user) return;

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        data: { first_name: firstName.trim(), last_name: lastName.trim() },
      });

      if (error) throw error;

      setUser((prev) =>
        prev
          ? {
              ...prev,
              user_metadata: {
                ...(prev.user_metadata || {}),
                first_name: firstName.trim(),
                last_name: lastName.trim(),
              },
            }
          : null
      );
      setOrigFirstName(firstName.trim());
      setOrigLastName(lastName.trim());
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error("Failed to update profile:", err);
      setFirstName(origFirstName);
      setLastName(origLastName);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setFirstName(origFirstName);
    setLastName(origLastName);
    setEditing(false);
  };

  if (loading) {
    return (
      <PageShell title="Profile" description="Your account details">
        <Card className="p-6">
          <div className="flex items-start gap-5">
            <div className="h-14 w-14 rounded-pill bg-[var(--tile)]" />
            <div className="flex-1 space-y-4">
              <div className="h-4 w-40 rounded-tick bg-[var(--tile)]" />
              <div className="h-4 w-32 rounded-tick bg-[var(--tile)]" />
              <div className="h-4 w-48 rounded-tick bg-[var(--tile)]" />
            </div>
          </div>
        </Card>
      </PageShell>
    );
  }

  if (!user) return null;

  const email = user.email || "";
  const joinedAt = new Date(user.created_at).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const displayName = `${firstName} ${lastName}`.trim();

  return (
    <PageShell title="Profile" description="Your account details">
      <Card className="p-6">
        <div className="flex items-start gap-5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-pill bg-[var(--tile)]">
            <UserIcon className="h-7 w-7 text-[var(--ink-2)]" strokeWidth={1.8} />
          </div>

          <div className="flex-1 min-w-0 space-y-5">
            {/* Name Section */}
            {(editing ? (
              <div className="space-y-3">
                <div>
                  <Label htmlFor="firstName" className={fieldLabel}>
                    First Name
                  </Label>
                  <Input
                    id="firstName"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    autoFocus
                  />
                </div>
                <div>
                  <Label htmlFor="lastName" className={fieldLabel}>
                    Surname
                  </Label>
                  <Input
                    id="lastName"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Surname"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" onClick={handleSave} disabled={saving}>
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    Save
                  </Button>
                  <Button size="sm" variant="outline" onClick={handleCancel}>
                    <X className="h-3.5 w-3.5" />
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <p className={metaLabel}>
                  Name
                </p>
                <p className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">
                  {displayName || "—"}
                </p>
              </div>
            ))}

            {/* Email - read only */}
            <div>
              <p className={metaLabel}>
                Email
              </p>
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-[var(--ink-3)]" strokeWidth={1.8} />
                <span className="t-body-s leading-[24px]">{email}</span>
              </div>
            </div>

            {/* Member Since - read only */}
            <div>
              <p className={metaLabel}>
                Member Since
              </p>
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-[var(--ink-3)]" strokeWidth={1.8} />
                <span className="t-body-s leading-[24px] tabular-nums">{joinedAt}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-end gap-3 border-t border-[var(--card-hair)] pt-4">
          {saved && (
            <span className="flex items-center gap-1 t-caption leading-[20px] font-medium text-[var(--success-text)]">
              <Check className="h-3.5 w-3.5" strokeWidth={2} />
              Saved
            </span>
          )}
          {!editing && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </Button>
          )}
        </div>
      </Card>

      {/* Subscription Card */}
      <Card className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[var(--ink-3)]" strokeWidth={1.8} />
              <p className={metaLabel}>
                Subscription
              </p>
            </div>
            <div>
              <p className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">
                {subscription.planName}
              </p>
              <p className="mt-0.5 t-small leading-[22px] text-[var(--ink-3)]">
                {formatSubscriptionStatus(subscription.status)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            {subscription.status === "free" && (
              <Button size="sm" asChild>
                <Link href="/app/checkout/confirm?plan=professional">
                  Upgrade Plan
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </Button>
            )}
            <ManageSubscriptionButton hasStripeSubscription={!!subscription.stripeCustomerId} />
          </div>
        </div>
      </Card>

    </PageShell>
  );
}
