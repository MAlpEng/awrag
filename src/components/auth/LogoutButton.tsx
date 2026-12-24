"use client";

import * as React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { LogOut, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogoutButtonProps {
  variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon";
  className?: string;
  children?: React.ReactNode;
  showIcon?: boolean;
}

export function LogoutButton({
  variant = "ghost",
  size = "default",
  className,
  children,
  showIcon = true,
  ...props
}: LogoutButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    setLoading(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error("Logout error:", error);
        // Still redirect even if there's an error
      }

      // Clear any client-side state and redirect
      window.location.href = "/login";
    } catch (err) {
      console.error("Unexpected logout error:", err);
      // Still redirect on error
      window.location.href = "/login";
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleLogout}
      disabled={loading}
      className={cn(className)}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          {children && <span className="ml-2">Signing out...</span>}
        </>
      ) : (
        <>
          {showIcon && <LogOut className="h-4 w-4" />}
          {children && <span className={showIcon ? "ml-2" : ""}>{children}</span>}
        </>
      )}
    </Button>
  );
}

// Convenience exports for common use cases
export function LogoutIconButton(props: Omit<LogoutButtonProps, 'children' | 'showIcon'>) {
  return (
    <LogoutButton size="icon" showIcon={true} {...props}>
      <span className="sr-only">Logout</span>
    </LogoutButton>
  );
}

export function LogoutTextButton(props: Omit<LogoutButtonProps, 'children'>) {
  return (
    <LogoutButton {...props}>
      Sign out
    </LogoutButton>
  );
}