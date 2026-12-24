"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormField, FormError, FormSuccess } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, Lock, ArrowLeft, CheckCircle, Loader2 } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";

const MIN_PASSWORD_LENGTH = 8;

/*
 * Vertrag 2.4/2.6: dieselbe Auth-Karte wie /login (/forgot-password):
 * --card auf --paper, Felder aus dem Input-Primitiv, genau ein gefuellter CTA,
 * Fehler in --danger-text mit Handlungsanweisung, Links in --accent-text.
 * Keine neue Komponente, keine neuen Tokens.
 *
 * Die Session kommt vom Recovery-Link (Admin-generiert -> /auth/callback ->
 * hierher). Ohne Session zeigen wir keine Eingabefelder: ein Formular, das
 * beim Absenden nur "keine Session" zurueckgibt, ist eine Sackgasse.
 */
type Status = "checking" | "no-session" | "ready" | "done";

export default function UpdatePasswordPage() {
  const [status, setStatus] = useState<Status>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const supabase = createClient();

    /*
     * Recovery-Links von GoTrue liefern die Session im URL-Fragment
     * (#access_token=...&refresh_token=...&type=recovery), nicht als ?code=.
     * Der Server-Callback tauscht nur ?code=; ohne diesen Schritt sieht
     * getSession() nichts und die Seite meldet faelschlich "abgelaufen".
     * Nach dem Uebernehmen wird das Fragment aus der Adresszeile entfernt.
     */
    const adoptHashSession = async () => {
      const search = new URLSearchParams(window.location.search);
      const code = search.get('code');

      /*
       * PKCE-Links (der Weg ueber /forgot-password) bringen einen ?code=.
       * Der Tausch muss hier im Browser passieren: in einer Server-Komponente
       * gesetzte Session-Cookies kommen nie beim Client an.
       */
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
        window.history.replaceState(null, '', window.location.pathname);
        return;
      }

      const rawHash = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : '';
      if (!rawHash) return;

      const params = new URLSearchParams(rawHash);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      if (!accessToken || !refreshToken) return;

      await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      window.history.replaceState(null, '', window.location.pathname);
    };

    adoptHashSession()
      .catch(() => undefined)
      .then(() => supabase.auth.getSession())
      .then(({ data }) => {
        if (!active) return;
        setStatus(data.session ? 'ready' : 'no-session');
      })
      .catch(() => {
        if (!active) return;
        setStatus('no-session');
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    if (password !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.updateUser({ password });

      if (authError) {
        setError(authError.message);
        setLoading(false);
        return;
      }

      setStatus("done");
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      console.error("Update password error:", err);
      setError("Could not save the new password. Try again.");
    } finally {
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

            {status === "checking" && (
              <div className="flex flex-col items-center gap-3 text-center">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--ink-3)]" />
                <p className="t-small">Checking your reset link…</p>
              </div>
            )}

            {status === "no-session" && (
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-2">
                  <h1 className="t-h2">Link expired</h1>
                  <p className="t-small">
                    This link is invalid or expired. Request a new reset link and open it
                    again.
                  </p>
                </div>

                <Button asChild className="w-full">
                  <Link href="/forgot-password">Request a new link</Link>
                </Button>

                <Link
                  href="/login"
                  className="t-small inline-flex items-center justify-center gap-1 font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </Link>
              </div>
            )}

            {status === "ready" && (
              <>
                <div className="flex flex-col gap-2">
                  <h1 className="t-h2">Set a new password</h1>
                  <p className="t-small">
                    Choose a password with at least {MIN_PASSWORD_LENGTH} characters.
                  </p>
                </div>

                <Form onSubmit={handleSubmit}>
                  <FormField>
                    <Label htmlFor="password">New password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter a new password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="pl-10 pr-10"
                        autoComplete="new-password"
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

                  <FormField>
                    <Label htmlFor="confirm-password">Repeat new password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
                      <Input
                        id="confirm-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Repeat the new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="pl-10"
                        autoComplete="new-password"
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
                        Saving
                      </>
                    ) : (
                      "Save new password"
                    )}
                  </Button>
                </Form>

                <div className="flex flex-col gap-2">
                  <p className="t-caption">
                    You will stay signed in on this device after the change.
                  </p>
                  <Link
                    href="/login"
                    className="t-small inline-flex items-center justify-center gap-1 font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Sign In
                  </Link>
                </div>
              </>
            )}

            {status === "done" && (
              <div className="flex flex-col items-center gap-4 text-center">
                <CheckCircle className="h-12 w-12 text-[var(--success)]" strokeWidth={1.75} />
                <h1 className="t-h2">Password updated</h1>
                <p className="t-small">
                  You can now sign in with your new password.
                </p>
                <FormSuccess>
                  The new password is stored. Other devices keep their current session
                  until they sign in again.
                </FormSuccess>
                <Button asChild className="w-full">
                  <Link href="/app/dashboard">Go to dashboard</Link>
                </Button>
              </div>
            )}
          </div>
        </Card>
      </div>
      <Footer />
    </div>
  );
}
