"use client";

import * as React from "react";
import { useState } from "react";
import { User, LogOut, LayoutGrid, UserRound, BarChart3, Key, Download } from "lucide-react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { createClient } from "@/lib/supabase/client";

interface UserMenuProps {
  userName: string;
  userEmail: string;
}

const useLogout = () => {
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error("Logout error:", error);
      }

      window.location.href = "/login";
    } catch (err) {
      console.error("Unexpected logout error:", err);
      window.location.href = "/login";
    } finally {
      setLoading(false);
    }
  };

  return { loading, handleLogout };
};

const LandingDropdownItems = ({ userName, userEmail, loading, handleLogout }: { userName: string; userEmail: string; loading: boolean; handleLogout: () => void }) => (
  <>
    <DropdownMenuLabel className="font-normal">
      <div className="flex flex-col space-y-1">
        <p className="t-body-s font-medium text-[var(--ink)] leading-none">{userName}</p>
        <p className="t-caption text-[var(--ink-3)] leading-none">{userEmail}</p>
      </div>
    </DropdownMenuLabel>
    <DropdownMenuSeparator />
    <Link href="/app/">
      <DropdownMenuItem>
        <LayoutGrid className="mr-2 h-4 w-4" />
        <span>Start App</span>
      </DropdownMenuItem>
    </Link>
    <Link href="/app/profile">
      <DropdownMenuItem>
        <UserRound className="mr-2 h-4 w-4" />
        <span>Profile</span>
      </DropdownMenuItem>
    </Link>
    <Link href="/app/dashboard">
      <DropdownMenuItem>
        <BarChart3 className="mr-2 h-4 w-4" />
        <span>Usage</span>
      </DropdownMenuItem>
    </Link>
    <Link href="/app/settings/api-keys">
      <DropdownMenuItem>
        <Key className="mr-2 h-4 w-4" />
        <span>API Keys</span>
      </DropdownMenuItem>
    </Link>
    <Link href="/app/downloads">
      <DropdownMenuItem>
        <Download className="mr-2 h-4 w-4" />
        <span>Downloads</span>
      </DropdownMenuItem>
    </Link>
    <DropdownMenuSeparator />
    <DropdownMenuItem
      onClick={handleLogout}
      disabled={loading}
    >
      <LogOut className="mr-2 h-4 w-4" />
      <span>{loading ? "Signing out..." : "Logout"}</span>
    </DropdownMenuItem>
  </>
);

const SidebarDropdownItems = ({ loading, handleLogout }: { loading: boolean; handleLogout: () => void }) => (
  <>
    <DropdownMenuItem
      onClick={handleLogout}
      disabled={loading}
    >
      <LogOut className="mr-2 h-4 w-4" />
      <span>{loading ? "Signing out..." : "Logout"}</span>
    </DropdownMenuItem>
  </>
);

export function UserMenu({ userName, userEmail }: UserMenuProps) {
  const { loading, handleLogout } = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="h-8 w-8 rounded-control border border-[var(--edge)] bg-[var(--tile)] text-[var(--ink-2)] flex items-center justify-center transition-colors [transition-duration:var(--dur-1)] hover:bg-[var(--tile-hi)] hover:text-[var(--ink)]">
          <User className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <LandingDropdownItems userName={userName} userEmail={userEmail} loading={loading} handleLogout={handleLogout} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function UserMenuWithInfo({ userName, userEmail }: UserMenuProps) {
  const { loading, handleLogout } = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-start gap-2 w-full px-2 py-1.5 rounded-control text-left transition-colors [transition-duration:var(--dur-1)] hover:bg-[var(--row)]">
          <div className="h-8 w-8 rounded-control border border-[var(--edge)] bg-[var(--tile)] text-[var(--ink-2)] flex items-center justify-center flex-shrink-0">
            <User className="h-4 w-4" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="t-body-s leading-[22px] font-medium text-[var(--ink)] truncate">{userName}</span>
            <span className="t-caption leading-[20px] text-[var(--ink-3)] truncate">{userEmail}</span>
          </div>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" side="top" className="w-56">
        <SidebarDropdownItems loading={loading} handleLogout={handleLogout} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
