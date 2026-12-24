import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { createClient } from "@/lib/supabase/server";
import { User as UserIcon, Mail, Calendar, Shield, Server } from "lucide-react";

// Example server component showing how to access user session
export async function UserProfileServer() {
  const supabase = createClient();

  // Get user session in Server Component
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error) {
    return (
      <Card className="p-6">
        <div className="flex items-center gap-2 text-[var(--danger-text)]">
          <Shield className="h-4 w-4" strokeWidth={1.8} />
          <span className="t-body-s leading-[24px]">Error loading user: {error.message}</span>
        </div>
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
          <Server className="h-6 w-6 text-[var(--ink-2)]" strokeWidth={1.8} />
        </div>
        <div>
          <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">
            User Profile (Server Component)
          </h3>
          <p className="t-small leading-[22px] text-[var(--ink-2)]">
            Accessed via createClient() from @/lib/supabase/server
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

        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-[var(--ink-3)]" strokeWidth={1.8} />
          <span className="t-body-s leading-[24px]">
            Rendered on server at {new Date().toISOString()}
          </span>
        </div>

        {user.app_metadata && Object.keys(user.app_metadata).length > 0 && (
          <div className="mt-4">
            <p className="mb-2 t-caption leading-[20px] font-medium text-[var(--ink-2)]">
              App Metadata
            </p>
            <pre className="overflow-x-auto rounded-tick border border-[var(--card-hair)] bg-[var(--tile)] p-2 font-mono t-mono leading-[20px] tabular-nums text-[var(--ink-2)]">
              {JSON.stringify(user.app_metadata, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </Card>
  );
}
