"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { HelpCircle, Mail, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { useInfoToast, useSuccessToast } from "@/hooks/useToast";

/*
 * Vertrag 2.4: Felder kommen aus dem Input-Primitiv (--tile-hi, --edge-ctl,
 * --r-s, h 44). Nur das Textarea braucht eigene Masse; Fokusring global.
 * Fehlertexte in --danger-text (2.6), disabled ist eine Flaechenstufe.
 */
const TEXTAREA =
  "t-body min-h-[168px] w-full resize-none rounded-control border border-[var(--edge-ctl)] bg-[var(--tile-hi)] p-3 text-[var(--ink)] placeholder:text-[var(--ink-3)] transition-colors [transition-duration:var(--dur-2)] hover:border-[var(--edge-ctl-hi)] focus:border-[var(--accent-line)]";

export default function SupportPage() {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const infoToast = useInfoToast();
  const successToast = useSuccessToast();

  useEffect(() => {
    const supabase = createClient();

    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
    };

    getUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!subject.trim() || !message.trim()) {
      infoToast("Missing Fields", "Add a subject and a message.");
      return;
    }

    if (message.length > 2000) {
      infoToast("Message Too Long", "Shorten the message to 2000 characters or less.");
      return;
    }

    setSubmitting(true);

    setTimeout(() => {
      successToast(
        "Message Received",
        "We reply within 24 hours on business days."
      );
      setSubject("");
      setMessage("");
      setSubmitting(false);
    }, 1000);
  };

  const characterCount = message.length;
  const characterLimit = 2000;
  const isOverLimit = characterCount > characterLimit;

  if (loading) {
    return (
      <MainLayout>
        <div className="mx-auto flex max-w-2xl justify-center py-12">
          <div className="h-12 w-12 animate-pulse rounded-pill border border-[var(--edge)] bg-[var(--tile)]" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <div className="flex flex-col gap-3">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
            <HelpCircle className="h-6 w-6 text-[var(--ink-2)]" strokeWidth={1.75} />
          </span>
          <h1 className="t-h1">Support &amp; Contact</h1>
          <p className="t-lead">Get help with using awRAG or report an issue.</p>
        </div>

        <Card>
          <CardContent className="flex flex-col gap-6 p-6">
            <div className="flex items-start gap-3 rounded-control border border-[var(--edge)] bg-[var(--tile)] p-4">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-2)]" strokeWidth={1.75} />
              <div className="flex flex-col gap-1">
                <p className="t-small">Use the form below or write to:</p>
                <a
                  href="mailto:support@awrag.io"
                  className="t-small font-semibold text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
                >
                  support@awrag.io
                </a>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <label className="t-small font-semibold text-[var(--ink)]">
                  Your Email
                </label>
                <Input
                  type="email"
                  value={user?.email || ""}
                  disabled
                  readOnly
                />
                <p className="t-caption">Email is filled from your account.</p>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="subject" className="t-small font-semibold text-[var(--ink)]">
                  Subject
                </label>
                <Input
                  id="subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief description of your issue or question"
                  required
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="message" className="t-small font-semibold text-[var(--ink)]">
                    Message
                  </label>
                  <Badge variant={isOverLimit ? "destructive" : "secondary"}>
                    {characterCount} / {characterLimit}
                  </Badge>
                </div>
                <textarea
                  id="message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your issue or question in detail."
                  rows={8}
                  className={`${TEXTAREA} ${
                    isOverLimit
                      ? "border-[var(--danger)]"
                      : "border-[var(--edge-ctl)]"
                  }`}
                  required
                />
                {isOverLimit && (
                  <p className="t-caption text-[var(--danger-text)]">
                    Message is too long. {characterLimit} characters maximum.
                  </p>
                )}
              </div>

              <Button
                type="submit"
                disabled={submitting || !subject.trim() || !message.trim() || isOverLimit}
                className="w-full"
              >
                {submitting ? (
                  <>
                    <Send className="h-4 w-4" />
                    Sending
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Send Message
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="t-caption flex flex-col gap-2">
          <p>We reply within 24 hours on business days.</p>
          <p>For urgent issues, put &quot;URGENT&quot; in the subject line.</p>
        </div>
      </div>
    </MainLayout>
  );
}
