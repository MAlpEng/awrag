import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { StepCard } from "@/components/how-it-works/StepCard";
import { YouTubeEmbed } from "@/components/how-it-works/YouTubeEmbed";
import {
  ArrowLeft,
  Download,
  Key,
  MousePointerClick,
  Sparkles,
  Shield,
  Zap,
  Globe,
  Check,
  Minus,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Browser Extension | awRAG.io",
  description: "Bring your private knowledge to every website without leaking it to Big Tech. Works on Gmail, Slack, Google Docs, and more.",
};

/*
 * Vertrag 2.5: keine Kartenfuellung je Seite, kein Emoji, kein Gradient.
 * Der Unterschied "ohne/mit awRAG" traegt Icon + Text.
 */
const WITHOUT = [
  "AI answers are generic, disconnected from your documents and notes",
  "You paste full-document context into chats, hitting token limits",
  "Research requires constant tab-switching between tools",
  "Your knowledge is scattered across apps with no single source of truth",
  "Every email, doc, or reply is written without your reference material",
];

const WITH = [
  "AI-powered side panel works on Gmail, Slack, Google Docs, LinkedIn, and more",
  "Copy richly formatted answers directly into any tool you're using",
  "One knowledge library accessible from every website you work on",
  "Answers are built only from your own documents, each with its citation",
  "Smarter retrieval delivers relevant, complete results with less noise",
];

const FEATURES = [
  {
    icon: Globe,
    title: "Works Everywhere",
    text: "Gmail, Slack, Google Docs, LinkedIn, Jira, Notion, and thousands of websites. Your knowledge follows you everywhere.",
  },
  {
    icon: Shield,
    title: "Your Data Stays Yours",
    text: "API key stored locally in your browser. SOC 2 security standards. Swiss data storage infrastructure.",
  },
  {
    icon: Zap,
    title: "Smarter Retrieval",
    text: "Intent-aware query expansion and two-stage hierarchical retrieval. More relevant, more complete, less noise.",
  },
  {
    icon: MousePointerClick,
    title: "Copy Any Format",
    text: "Copy as formatted text for Google Docs and Word, or as raw markdown for developers and technical writing.",
  },
];

export default function Page() {
  return (
    <div className="min-h-screen bg-background">
      <Header />

      <div className="container mx-auto max-w-7xl px-6 pt-20">
        <Link
          href="/how-to-use"
          className="t-small inline-flex items-center gap-2 text-[var(--ink-2)] transition-colors [transition-duration:var(--dur-1)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to How To Use</span>
        </Link>
      </div>

      <section className="px-6 pt-8 pb-16">
        <div className="container mx-auto flex max-w-5xl flex-col gap-4">
          <p className="t-label">Browser Extension</p>
          <h1 className="t-h1">
            Your intelligent librarian{" "}
            <span className="text-[var(--accent-text)]">on every website</span>
          </h1>
          <p className="t-lead max-w-3xl">
            Bring your private knowledge to every website without leaking it to Big Tech.
            Gmail, Slack, Google Docs, and everywhere you work.
          </p>

          <div className="mt-4">
            <Button asChild>
              <Link href="/app/downloads">
                Install the Extension
                <Download className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-5xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">See it in action</h2>
            <p className="t-body">
              See how the extension works on Gmail, Slack, Google Docs, and more.
            </p>
          </div>

          <div className="flex flex-col gap-6">
            {[
              { src: "/media/BrowserExtension_Step1.jpg", alt: "Browser Extension Setup - Step 1" },
              { src: "/media/BrowserExtension_Step2.jpg", alt: "Browser Extension Setup - Step 2" },
              { src: "/media/BrowserExtension_Step3.jpg", alt: "Browser Extension Setup - Step 3" },
            ].map((shot) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={shot.src}
                src={shot.src}
                alt={shot.alt}
                className="w-full rounded-surface border border-[var(--card-edge)] [box-shadow:var(--inner),var(--shadow-s)]"
              />
            ))}
          </div>

          <div className="mt-10">
            <YouTubeEmbed
              videoId="agsTnigowcw"
              title="awRAG.io Browser Extension - Installation and Usage Tutorial"
            />
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">Stop context-switching between tools</h2>
            <p className="t-body max-w-3xl">
              Your knowledge should follow you wherever you work, not just inside
              one AI chat window. Here is how awRAG.io changes that.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-4 p-6">
              <div className="flex flex-col gap-2">
                <p className="t-label">Without awRAG</p>
                <h3 className="t-h3">Scattered context</h3>
              </div>
              <ul className="flex flex-col gap-2">
                {WITHOUT.map((point) => (
                  <li key={point} className="t-small flex items-start gap-2">
                    <Minus
                      className="h-4 w-4 shrink-0 text-[var(--ink-3)]"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="flex flex-col gap-4 p-6">
              <div className="flex flex-col gap-2">
                <p className="t-label">awRAG.io Extension</p>
                <h3 className="t-h3">Your library on every site</h3>
              </div>
              <ul className="flex flex-col gap-2">
                {WITH.map((point) => (
                  <li key={point} className="t-small flex items-start gap-2">
                    <Check
                      className="h-4 w-4 shrink-0 text-[var(--success)]"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">How the extension works</h2>
            <p className="t-body max-w-2xl">
              Open your AI research assistant on any website.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <StepCard
              stepNumber={1}
              icon={Download}
              title="Install the Extension"
              description="Download from our Downloads page and install to Chrome or Firefox. Quick setup, no account needed beyond your awRAG.io login."
            />
            <StepCard
              stepNumber={2}
              icon={Key}
              title="Sign in with API Key"
              description="Get your API key from awRAG.io settings and sign in to the extension. Your API key is stored locally in your browser only."
            />
            <StepCard
              stepNumber={3}
              icon={Globe}
              title="Open Any Website"
              description="Navigate to Gmail, Slack, Google Docs, LinkedIn, an AI platform, or any site where you need your knowledge at hand."
            />
            <StepCard
              stepNumber={4}
              icon={MousePointerClick}
              title="Ask a Question in the Side Panel"
              description="Click the floating awRAG button or use Ctrl+Shift+L to open the side panel. Type your question and get a richly formatted answer from your documents."
            />
            <StepCard
              stepNumber={5}
              icon={Sparkles}
              title="Copy Into Any Tool"
              description="Copy your answer as formatted text for Gmail, Docs, and Word, or as raw markdown for developers. Paste directly into whatever you're working on."
            />
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">Key features</h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card key={feature.title} className="flex flex-col gap-3 p-6">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                    <Icon className="h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.75} />
                  </span>
                  <h3 className="t-h3">{feature.title}</h3>
                  <p className="t-small">{feature.text}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
