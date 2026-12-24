"use client";

import * as React from "react";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormField, FormError } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, Mail, Lock, Loader2 } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";

/*
 * Vertrag 2.4/2.6: Auth-Karte --card auf --paper, Radius --r-l, Felder aus dem
 * Input-Primitiv, genau ein gefuellter CTA. Fehler sagen, was passiert ist und
 * was zu tun ist. Links tragen --accent-text.
 */
export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!email || !password) {
      setError("Add your email and password.");
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        setError(authError.message);
        setLoading(false);
        return;
      }

      if (data.user) {
        const returnTo = searchParams.get('return_to');
        if (returnTo) {
          router.push(returnTo);
        } else {
          router.push('/app/library');
        }
      }
    } catch (err) {
      console.error("Login error:", err);
      setError("Sign-in failed. Try again.");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <div className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-[420px] p-6">
          <div className="flex flex-col gap-6">
            {/* Marke */}
            <div className="flex items-center justify-center gap-3">
              <div className="relative h-8 w-8">
                <Image
                  src="/media/RAGBox_Logo_v3.svg"
                  alt="awRAG Logo"
                  fill
                  className="object-contain"
                />
              </div>
              <span className="font-brand t-h3 font-bold tracking-wider text-[var(--ink)]">
                awRAG
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <h1 className="t-h2">Welcome back</h1>
              <p className="t-small">Sign in to your account to continue.</p>
            </div>

            <Form onSubmit={handleSubmit}>
              <FormField>
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                    disabled={loading}
                    required
                  />
                </div>
              </FormField>

              <FormField>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-10"
                    disabled={loading}
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1/2 h-9 w-9 min-h-9 -translate-y-1/2"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={loading}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </FormField>

              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="t-small font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                >
                  Forgot password?
                </Link>
              </div>

              {error && <FormError>{error}</FormError>}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Signing In
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </Form>

            <div className="flex flex-col gap-3">
              <p className="t-small">
                Don&apos;t have an account?{" "}
                <Link
                  href="/signup"
                  className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                >
                  Sign Up
                </Link>
              </p>
              <p className="t-caption">
                By signing in, you agree to our{" "}
                <Link href="/terms-of-service" className="underline underline-offset-[3px]">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link href="/privacy-policy" className="underline underline-offset-[3px]">
                  Privacy Policy
                </Link>
                .
              </p>
            </div>
          </div>
        </Card>
      </div>
      <Footer />
    </div>
  );
}
