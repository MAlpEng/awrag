"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import { User as UserIcon, Mail, Calendar, Shield } from "lucide-react";

// Example client component showing how to access user session
export function UserProfileClient() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();

    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
    };

    getUser();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <Card className="space-y-3 p-6">
        <div className="h-4 w-1/3 rounded-tick bg-[var(--tile)]" />
        <div className="h-4 w-1/2 rounded-tick bg-[var(--tile)]" />
        <div className="h-4 w-2/3 rounded-tick bg-[var(--tile)]" />
      </Card>
    );
  }

  if (!user) {
    return (
      <Card className="p-6">
        <p className="t-body-s leading-[24px] text-[var(--ink-2)]">No user session found</p>
      </Card>
    );
  }

  return (
    <Card className="space-y-4 p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-pill bg-[var(--tile)]">
          <UserIcon className="h-6 w-6 text-[var(--ink-2)]" strokeWidth={1.8} />
        </div>
        <div>
          <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">
            User Profile (Client Component)
          </h3>
          <p className="t-small leading-[22px] text-[var(--ink-2)]">
            Accessed via createClient() in useEffect
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-[var(--ink-3)]" strokeWidth={1.8} />
          <span className="t-body-s leading-[24px]">{user.email}</span>
          {user.email_confirmed_at && (
            <Badge variant="secondary" className="t-caption">
              Confirmed
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[var(--ink-3)]" strokeWidth={1.8} />
          <span className="t-body-s leading-[24px]">
            Joined {new Date(user.created_at).toLocaleDateString()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[var(--ink-3)]" strokeWidth={1.8} />
          <span className="t-body-s leading-[24px] tabular-nums">ID: {user.id}</span>
        </div>

        {user.user_metadata && Object.keys(user.user_metadata).length > 0 && (
          <div className="mt-4">
            <p className="mb-2 t-caption leading-[20px] font-medium text-[var(--ink-2)]">
              User Metadata
            </p>
            <pre className="overflow-x-auto rounded-tick border border-[var(--card-hair)] bg-[var(--tile)] p-2 font-mono t-mono leading-[20px] tabular-nums text-[var(--ink-2)]">
              {JSON.stringify(user.user_metadata, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </Card>
  );
}
