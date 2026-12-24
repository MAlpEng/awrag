"use client";

import * as React from "react";
import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

interface AuthWrapperProps {
  children: React.ReactNode;
}

// Pages that don't require authentication
const PUBLIC_ROUTES = ['/', '/login', '/signup', '/auth'];

// Protected routes that require authentication
const isProtectedRoute = (pathname: string) => pathname.startsWith('/app');

export function AuthWrapper({ children }: AuthWrapperProps) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const supabase = createClient();

    // Get initial session
    const getUser = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();

        // If no user and on a protected route, redirect to login
        if (!user && isProtectedRoute(pathname)) {
          router.push('/login');
          return;
        }

        // If user exists and on login/signup page, redirect to the app library
        // DO NOT redirect from /auth/callback - it handles its own redirects
        if (user && (pathname === '/login' || pathname === '/signup')) {
          router.push('/app/library');
          return;
        }
      } catch (error) {
        console.error('Error getting user:', error);
        // On error, if on protected route, redirect to login
        if (isProtectedRoute(pathname)) {
          router.push('/login');
        }
      }
    };

    getUser();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_OUT' || !session) {
          // User signed out, redirect to login if on protected route
          if (isProtectedRoute(pathname)) {
            router.push('/login');
          }
        } else if (event === 'SIGNED_IN' && session?.user) {
          // User signed in, redirect away from auth pages to the app library
          // DO NOT redirect from /auth/callback - let it handle plan confirmation redirects
          if (pathname === '/login' || pathname === '/signup') {
            router.push('/app/library');
          }
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [router, pathname]);

  // Render children immediately so server-rendered HTML reaches the client
  // and is indexable by crawlers. Auth redirects are triggered above via
  // router.push() inside the effect, so blocking render here is unnecessary.
  return <>{children}</>;
}