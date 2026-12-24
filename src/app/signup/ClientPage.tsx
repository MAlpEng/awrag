"use client";

import * as React from "react";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormField, FormError, FormSuccess } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, Mail, Lock, Loader2, CheckCircle, User, Shield } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";

/*
 * Vertrag 2.4/2.6: Auth-Karte --card auf --paper, Radius --r-l, Felder aus dem
 * Input-Primitiv, genau ein gefuellter CTA. Der Missionssatz ist ein Callout mit
 * 2-px-Akzentkante auf --tile, kein getoenter Karteikasten und kein Glow.
 */
export default function SignupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planSlug = searchParams.get('plan');
  const referralSource = searchParams.get('ref');
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [emailSent, setEmailSent] = useState(false);

  const validateForm = () => {
    if (!firstName || !lastName || !email || !password || !confirmPassword) {
      setError("Add your first name, last name, email and password.");
      return false;
    }

    if (firstName.length < 2) {
      setError("First name is too short. Use at least 2 characters.");
      return false;
    }

    if (lastName.length < 2) {
      setError("Last name is too short. Use at least 2 characters.");
      return false;
    }

    if (password.length < 6) {
      setError("Password is too short. Use at least 6 characters.");
      return false;
    }

    if (password !== confirmPassword) {
      setError("The two passwords do not match.");
      return false;
    }

    if (!termsAccepted) {
      setError("Accept the Terms of Service and Privacy Policy to continue.");
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError("That email address is not valid. Check the spelling.");
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    if (!validateForm()) {
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();

      const callbackUrl = planSlug && ['professional', 'team'].includes(planSlug)
        ? `${window.location.origin}/auth/callback?plan=${planSlug}`
        : `${window.location.origin}/auth/callback`;

      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: callbackUrl,
          data: {
            first_name: firstName,
            last_name: lastName,
            ...(referralSource && { referral_source: referralSource }),
          },
        },
      });

      if (authError) {
        setError(authError.message);
        setLoading(false);
        return;
      }

      if (data.user) {
        try {
          await fetch('/api/consent', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              user_id: data.user.id,
              consent_type: 'terms_and_privacy',
              consent_given: true,
            }),
          });
        } catch (consentError) {
          console.error('Error storing consent:', consentError);
        }

        if (data.user.email_confirmed_at) {
          setSuccess("Account created. Redirecting.");
        } else {
          setEmailSent(true);
          setSuccess(
            `Confirmation email sent to ${email}. Open the link in that mail to activate the account.`
          );
        }
      }
    } catch (err) {
      console.error("Signup error:", err);
      setError("Sign-up failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  if (emailSent) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <div className="flex flex-1 items-center justify-center p-4">
          <Card className="w-full max-w-[420px] p-6">
            <div className="flex flex-col items-center gap-4 text-center">
              <CheckCircle className="h-12 w-12 text-[var(--success)]" strokeWidth={1.75} />
              <h1 className="t-h2">Check your email</h1>
              <p className="t-small">
                We&apos;ve sent a confirmation link to{" "}
                <span className="font-semibold text-[var(--ink)]">{email}</span>
              </p>
              <FormSuccess>{success}</FormSuccess>
              <p className="t-small">
                Didn&apos;t receive the email? Check your spam folder or{" "}
                <button
                  onClick={() => {
                    setEmailSent(false);
                    setSuccess("");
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
              <h1 className="t-h2">Take back your data</h1>
              <p className="t-small">Join the resistance against Big Tech data exploitation.</p>
            </div>

            {/* Missionssatz als Callout: 2-px-Akzentkante auf --tile */}
            <div className="flex items-start gap-3 rounded-control border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] p-4">
              <Shield className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-2)]" strokeWidth={1.75} />
              <p className="t-small italic">
                &ldquo;Your documents belong to you. Period. We&apos;ll never sell your data, train AI on your files, or share them with third parties.&rdquo;
              </p>
            </div>

            <Form onSubmit={handleSubmit}>
              <FormField>
                <Label htmlFor="firstName">First Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                  <Input
                    id="firstName"
                    type="text"
                    placeholder="Enter your first name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="pl-10"
                    disabled={loading}
                    required
                  />
                </div>
              </FormField>

              <FormField>
                <Label htmlFor="lastName">Last Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                  <Input
                    id="lastName"
                    type="text"
                    placeholder="Enter your last name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="pl-10"
                    disabled={loading}
                    required
                  />
                </div>
              </FormField>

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
                    placeholder="Create a password"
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
                <p className="t-caption">At least 6 characters</p>
              </FormField>

              <FormField>
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Confirm your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="pl-10 pr-10"
                    disabled={loading}
                    required
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1/2 h-9 w-9 min-h-9 -translate-y-1/2"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    disabled={loading}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </FormField>

              {error && <FormError>{error}</FormError>}
              {success && <FormSuccess>{success}</FormSuccess>}

              <div className="flex items-start gap-2">
                <Checkbox
                  id="terms"
                  checked={termsAccepted}
                  onCheckedChange={(checked) => setTermsAccepted(checked as boolean)}
                  disabled={loading}
                />
                <label
                  htmlFor="terms"
                  className="t-caption cursor-pointer"
                >
                  I agree to the{" "}
                  <Link
                    href="/terms-of-service"
                    className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                    target="_blank"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy-policy"
                    className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                    target="_blank"
                  >
                    Privacy Policy
                  </Link>
                  .
                </label>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Account
                  </>
                ) : (
                  "Create Account"
                )}
              </Button>

              <p className="t-caption flex items-center justify-center gap-1.5 text-center">
                <Shield className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                We never sell this email or train AI on your documents.
              </p>
            </Form>

            <p className="t-small">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
              >
                Sign In
              </Link>
            </p>
          </div>
        </Card>
      </div>
      <Footer />
    </div>
  );
}
