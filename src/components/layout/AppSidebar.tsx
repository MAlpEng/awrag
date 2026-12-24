"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { UserMenuWithInfo } from "./UserMenu";
import {
  Upload,
  FolderOpen,
  Search,
  LayoutDashboard,
  Settings,
  User,
  Download,
  BookOpen,
  Archive,
  Key,
  ExternalLink,
} from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
  badgeKey?: "library";
}

interface NavLinkProps extends NavItem {
  active: boolean;
}

function isPathActive(pathname: string, href: string, exact: boolean, allHrefs: string[]) {
  if (exact) return pathname === href;
  if (pathname === href) return true;
  // BeginsWith match, but avoid highlighting less-specific entries when a
  // more specific nav item exists for the same path (e.g. /app/settings vs
  // /app/settings/api-keys). Only highlight nav entry N if pathname starts
  // with N's segment prefix AND no other registered href is a longer match.
  if (!pathname.startsWith(href + "/") && !pathname.startsWith(href)) return false;
  return !allHrefs.some(
    (other) =>
      other !== href &&
      other.length > href.length &&
      (pathname === other || pathname.startsWith(other + "/"))
  );
}

// Settings has nested sub-routes (api-keys). We expose a tiny disclosure row.
function NavLink({ href, label, icon: Icon, active, badgeKey }: NavLinkProps) {
  const [count, setCount] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (badgeKey !== "library") return;
    let active = true;
    fetch("/api/projects")
      .then((r) => r.json())
      .then((result) => {
        if (active && result?.success) setCount((result.data || []).length);
      })
      .catch(() => {})
      .finally(() => {});
    return () => {
      active = false;
    };
  }, [badgeKey]);

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-11 items-center gap-3 rounded-control px-3 t-body-s leading-[22px]",
        "transition-colors [transition-duration:var(--dur-2)]",
        active
          ? "bg-[var(--tile-hi)] text-[var(--ink)]"
          : "text-[var(--ink-2)] hover:bg-[var(--row)] hover:text-[var(--ink)]"
      )}
    >
      {active && (
        <span
          aria-hidden
          className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-0.5 rounded-r-pill bg-[var(--accent-text)]"
        />
      )}
      <Icon
        className={cn(
          "h-4 w-4 shrink-0 transition-colors",
          active ? "text-[var(--accent-text)]" : "text-[var(--ink-2)] group-hover:text-[var(--ink)]"
        )}
      />
      <span className="flex-1 truncate">{label}</span>
      {badgeKey === "library" && count !== null && count > 0 && (
        <Badge
          variant="secondary"
          className="h-5 border-[var(--edge)] bg-[var(--tile)] px-1.5 t-caption text-[var(--ink-2)]"
        >
          {count}
        </Badge>
      )}
    </Link>
  );
}

function NavGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="px-3 mb-2 t-label font-bold uppercase tracking-[0.09em] text-[var(--ink-3)]">
        {label}
      </div>
      <nav className="space-y-0.5">{children}</nav>
    </div>
  );
}

const LIBRARY_NAV: NavItem[] = [
  { href: "/app/library", label: "My Library", icon: FolderOpen, exact: true, badgeKey: "library" },
  { href: "/app/search", label: "Search Library", icon: Search, exact: true },
  { href: "/app/upload", label: "Upload", icon: Upload, exact: true },
  { href: "/app/import/zotero", label: "Import From Zotero", icon: BookOpen, exact: true },
  { href: "/app/import/literature", label: "Import RIS/BibTeX Zip", icon: Archive, exact: true },
];

const EXTENSION_NAV: NavItem[] = [
  { href: "/app/downloads", label: "Downloads", icon: Download, exact: true },
  { href: "/app/how-to-use/browser-extension", label: "Setup Guide", icon: BookOpen, exact: true },
];

const ACCOUNT_NAV: NavItem[] = [
  { href: "/app/dashboard", label: "Usage", icon: LayoutDashboard, exact: false },
  { href: "/app/settings/api-keys", label: "API Keys", icon: Key, exact: false },
  { href: "/app/profile", label: "Profile", icon: User, exact: true },
];

export function AppSidebar() {
  const pathname = usePathname();
  const allHrefs = React.useMemo(
    () => [...LIBRARY_NAV, ...EXTENSION_NAV, ...ACCOUNT_NAV].map((n) => n.href),
    []
  );

  return (
    <div className="flex flex-col min-h-full">
      <div className="px-3 py-4">
        <NavGroup label="Knowledge Hub">
          {LIBRARY_NAV.map((item) => (
            <NavLink
              key={item.href}
              {...item}
              active={isPathActive(pathname, item.href, !!item.exact, allHrefs)}
            />
          ))}
        </NavGroup>

        <NavGroup label="Browser Extension">
          {EXTENSION_NAV.map((item) => (
            <NavLink
              key={item.href}
              {...item}
              active={isPathActive(pathname, item.href, !!item.exact, allHrefs)}
            />
          ))}
        </NavGroup>

        <NavGroup label="Account">
          {ACCOUNT_NAV.map((item) => (
            <NavLink
              key={item.href}
              {...item}
              active={isPathActive(pathname, item.href, !!item.exact, allHrefs)}
            />
          ))}
        </NavGroup>
      </div>

      <SidebarFooter />
    </div>
  );
}

function SidebarFooter() {
  const [user, setUser] = React.useState<{
    name: string;
    email: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { createClient } = await import("@/lib/supabase/client");
        const supabase = createClient();
        const {
          data: { user: supaUser },
        } = await supabase.auth.getUser();
        if (active && supaUser) {
          const fn = (supaUser.user_metadata?.first_name as string) || "";
          const ln = (supaUser.user_metadata?.last_name as string) || "";
          const fullName = `${fn} ${ln}`.trim();
          setUser({
            name: fullName || supaUser.email?.split("@")[0] || "User",
            email: supaUser.email || "",
          });
        }
      } catch {
        // fallthrough — UserMenu handles missing user gracefully
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mt-auto border-t border-[var(--edge)] p-3">
      {user ? (
        <UserMenuWithInfo userName={user.name} userEmail={user.email} />
      ) : (
        <div className="flex items-start gap-2 px-2 py-1.5 rounded-control t-body-s text-[var(--ink-3)]">
          <span className="h-8 w-8 rounded-control border border-[var(--edge)] bg-[var(--row)] animate-pulse flex-shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="h-3 w-24 rounded-tick bg-[var(--row)] animate-pulse mb-1" />
            <span className="h-2.5 w-20 rounded-tick bg-[var(--row)] animate-pulse" />
          </div>
        </div>
      )}
      <Link
        href="/"
        className="mt-2 flex h-9 items-center justify-between rounded-control px-2 t-caption leading-[20px] text-[var(--ink-3)] transition-colors hover:bg-[var(--row)] hover:text-[var(--ink)]"
      >
        <span>Learn more about awRAG.io</span>
        <ExternalLink className="h-4 w-4" />
      </Link>
    </div>
  );
}
