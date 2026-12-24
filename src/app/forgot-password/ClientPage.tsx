"use client";

import * as React from "react";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormField, FormError, FormSuccess } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, Mail, Loader2, CheckCircle } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";

/*
 * Vertrag 2.4/2.6: eine Karte --card auf --paper, ein gefuellter CTA,
 * Fehler in --danger-text mit Handlungsanweisung.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!email) {
      setError("Add your email address.");
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.resetPasswordForEmail(
        email,
        {
          redirectTo: `${window.location.origin}/update-password`,
        }
      );

      if (authError) {
        setError(authError.message);
        setLoading(false);
        return;
      }

      setSuccess(true);
    } catch (err) {
      console.error("Reset password error:", err);
      setError("Reset failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <div className="flex flex-1 items-center justify-center p-4">
          <Card className="w-full max-w-[420px] p-6">
            <div className="flex flex-col items-center gap-4 text-center">
              <CheckCircle className="h-12 w-12 text-[var(--success)]" strokeWidth={1.75} />
              <h1 className="t-h2">Check your email</h1>
              <p className="t-small">
                We&apos;ve sent a password reset link to{" "}
                <span className="font-semibold text-[var(--ink)]">{email}</span>
              </p>
              <FormSuccess>
                If an account exists with that email, you will receive a password reset link shortly.
              </FormSuccess>
              <p className="t-small">
                Didn&apos;t receive the email? Check your spam folder or{" "}
                <button
                  onClick={() => {
                    setSuccess(false);
                    setError("");
                  }}
                  className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                >
                  try again
                </button>
                .
              </p>
              <Button asChild variant="secondary" className="w-full">
                <Link href="/login">Back to Sign In</Link>
              </Button>
            </div>
          </Card>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <div className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-[420px] p-6">
          <div className="flex flex-col gap-6">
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
              <h1 className="t-h2">Reset password</h1>
              <p className="t-small">Enter your email and we&apos;ll send you a reset link.</p>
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

              {error && <FormError>{error}</FormError>}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending
                  </>
                ) : (
                  "Send Reset Link"
                )}
              </Button>
            </Form>

            <Link
              href="/login"
              className="t-small inline-flex items-center justify-center gap-1 font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </Link>
          </div>
        </Card>
      </div>
      <Footer />
    </div>
  );
}
