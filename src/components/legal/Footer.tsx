"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Shield, FileText, Cookie, Lock, Linkedin, Youtube } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";

export function Footer() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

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

  return (
    <footer className="mt-auto border-t border-[var(--edge)] bg-[var(--surface)]">
      <div className="sec-in py-16">
        <div className="grid grid-cols-1 gap-[var(--grid-gap)] md:grid-cols-4">
          <div>
            <h3 className="t-small leading-[22px] font-semibold text-[var(--ink)] mb-4">awRAG.io</h3>
            <p className="t-small leading-[22px] text-[var(--ink-2)] mb-4">
              Open-source knowledge and search for your own documents. Your files are never scanned, sold, or used for AI training.
            </p>
            <p className="t-caption leading-[20px] text-[var(--ink-3)]">
              © {new Date().getFullYear()} awRAG.io
            </p>
            {/* Der kostenlose Weg steht als Link, nicht als Statusmeldung: die
                Variante ohne Konto ist jetzt ein Produkt, kein Vorhaben. */}
            <p className="t-caption leading-[20px] text-[var(--ink-3)] mt-2">
              <Link
                href="/self-host"
                className="underline [text-underline-offset:3px] transition-colors hover:text-[var(--accent-text)]"
              >
                Self-hosting
              </Link>
              : the same stack, on your hardware, free.
            </p>
            {/* AGPL Section 13: wer die Instanz im Netz benutzt, muss den Quelltext
                finden koennen. Deshalb der Link hier und nicht nur im Repo. */}
            <p className="t-caption leading-[20px] text-[var(--ink-3)] mt-2">
              Source code:{" "}
              <a
                href="https://github.com/MAlpEng/awrag"
                target="_blank"
                rel="noopener noreferrer"
                className="underline [text-underline-offset:3px] transition-colors hover:text-[var(--accent-text)]"
              >
                github.com/MAlpEng/awrag
              </a>{" "}
              (AGPL-3.0)
            </p>
          </div>

          <div>
            <h3 className="t-small leading-[22px] font-semibold text-[var(--ink)] mb-4">Legal</h3>
            <ul className="space-y-2 t-small leading-[22px]">
              <li>
                <Link
                  href="/privacy-policy"
                  className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px] flex items-center gap-2"
                >
                  <Shield className="h-4 w-4" />
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms-of-service"
                  className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px] flex items-center gap-2"
                >
                  <FileText className="h-4 w-4" />
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  href="/cookie-policy"
                  className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px] flex items-center gap-2"
                >
                  <Cookie className="h-4 w-4" />
                  Cookie Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/security"
                  className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px] flex items-center gap-2"
                >
                  <Lock className="h-4 w-4" />
                  Security & Compliance
                </Link>
              </li>
            </ul>
          </div>

          {user ? (
            /* Logged-In Product Links */
            <div>
              <h3 className="t-small leading-[22px] font-semibold text-[var(--ink)] mb-4">Product</h3>
              <ul className="space-y-2 t-small leading-[22px]">
                <li>
                  <Link
                    href="/app/upload"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Upload Documents
                  </Link>
                </li>
                <li>
                  <Link
                    href="/app/library"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    My Library
                  </Link>
                </li>
                <li>
                  <Link
                    href="/app/search"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Search Library
                  </Link>
                </li>
                <li>
                  <Link
                    href="/blog"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Blog
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#pricing"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Pricing
                  </Link>
                </li>
              </ul>
            </div>
          ) : (
            /* Logged-Out Product Links */
            <div>
              <h3 className="t-small leading-[22px] font-semibold text-[var(--ink)] mb-4">Product</h3>
              <ul className="space-y-2 t-small leading-[22px]">
                <li>
                  <Link
                    href="/#technology"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Technology
                  </Link>
                </li>
                <li>
                  <Link
                    href="/self-host"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Self-hosting
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#connect-ai"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    ConnectAI
                  </Link>
                </li>
                <li>
                  <Link
                    href="/blog"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Blog
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#pricing"
                    className="text-[var(--ink-2)] transition-colors hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                  >
                    Pricing
                  </Link>
                </li>
              </ul>
            </div>
          )}

          <div>
            <h3 className="t-small leading-[22px] font-semibold text-[var(--ink)] mb-4">Get In Touch</h3>
            <ul className="space-y-2 t-small leading-[22px] text-[var(--ink-2)]">
              <li>
                <Link
                  href="/founder"
                  className="transition-colors text-[var(--ink-2)] hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                >
                  Connect With Founder
                </Link>
              </li>
              <li>
                <Link
                  href="/connect"
                  className="transition-colors text-[var(--ink-2)] hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                >
                  Connect your agent
                </Link>
              </li>
              <li>
                <Link
                  href="/support"
                  className="transition-colors text-[var(--ink-2)] hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                >
                  Contact & Support
                </Link>
              </li>
              <li>
                <a
                  href="mailto:contact@awrag.io"
                  className="transition-colors text-[var(--ink-2)] hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                >
                  contact@awrag.io
                </a>
              </li>
              <li className="pt-2">
                <div className="flex items-center gap-3">
                  <a
                    href="https://www.linkedin.com/company/awrag-io/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors text-[var(--ink-2)] hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                    aria-label="LinkedIn"
                  >
                    <Linkedin className="h-5 w-5" />
                  </a>
                  <a
                    href="https://www.youtube.com/@awRAG-io"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition-colors text-[var(--ink-2)] hover:text-[var(--accent-text)] hover:underline [text-underline-offset:3px]"
                    aria-label="YouTube"
                  >
                    <Youtube className="h-5 w-5" />
                  </a>
                </div>
              </li>
              <li className="pt-2">
                <div className="inline-flex items-center gap-2 t-label font-semibold bg-[var(--success-soft)] text-[var(--success-text)] px-3 py-1.5 rounded-pill border border-[var(--edge)]">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-pill bg-[var(--success)] opacity-75"></span>
                    <span className="relative inline-flex rounded-pill h-2 w-2 bg-[var(--success)]"></span>
                  </span>
                  EU Data Storage
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--edge)]">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 t-caption leading-[20px] text-[var(--ink-3)]">
            <p>
              All data stored exclusively in the European Union • We never train AI on your data • GDPR Compliant • Encrypted & Secure • Built with SOC 2 data security standards
            </p>
            <p>
The convenience of Google Drive. None of the data exploitation.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
