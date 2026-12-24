import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { StepCard } from "@/components/how-it-works/StepCard";
import { YouTubeEmbed } from "@/components/how-it-works/YouTubeEmbed";

import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Database,
  Sparkles,
  CheckCircle2,
  Zap,
  Globe,
  Shield,
  Search,
  Check,
  Minus,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Zotero Import | awRAG.io",
  description: "Your research library belongs to you. Import your entire Zotero collection once, own it forever. No Big Tech scanning your papers.",
};

/*
 * Vertrag 2.5: keine Kartenfuellung je Seite, kein Emoji, kein Gradient.
 * Der Unterschied "manuell/mit awRAG" traegt Icon + Text.
 */
const MANUAL = [
  "Upload each paper individually (tedious and time-consuming)",
  "Context window limits (max ~500 pages per session)",
  "High token costs ($$$) for large documents",
  "Data uploaded to third-party AI platforms (privacy risk)",
  "Vendor lock-in (can't switch AI models)",
];

const WITH_RAG = [
  "One-click import of entire Zotero library",
  "Query 10,000+ papers without context limits",
  "Predictable pricing (no surprise token costs)",
  "Swiss data sovereignty (SOC 2 certified EU infrastructure)",
  "Use with ANY AI model (GPT, Claude, Gemini, etc.)",
];

const EMBEDDING_FEATURES = [
  {
    icon: Search,
    title: "Semantic Search",
    text: "Find papers by meaning, not just keywords. Search across concepts and related topics.",
  },
  {
    icon: Globe,
    title: "100+ Languages",
    text: "Query in any language and get relevant results from papers in different languages.",
  },
  {
    icon: Zap,
    title: "Infinite Scale",
    text: "RAG technology retrieves only relevant sections, making massive libraries instantly queryable.",
  },
  {
    icon: Shield,
    title: "Swiss Security",
    text: "Your research stays secure in Switzerland on SOC 2 certified EU infrastructure.",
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
          <p className="t-label">Zotero Library Import</p>
          <h1 className="t-h1">
            Stop uploading 1000s of papers.{" "}
            <span className="text-[var(--accent-text)]">Import once, query everywhere.</span>
          </h1>
          <p className="t-lead max-w-3xl">
            Your research library belongs to you. Import your entire Zotero collection
            once, own it forever. No Big Tech scanning your papers.
          </p>

          <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row">
            <Button asChild>
              <Link href="/app/import/zotero">
                Start Importing Your Library
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/signup">Create Account</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-5xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">Watch Zotero import in action</h2>
            <p className="t-body">
              See how easy it is to import thousands of papers in seconds.
            </p>
          </div>

          <YouTubeEmbed
            videoId="rj1t2kE3PEM"
            title="Zotero Library Import Tutorial - awRAG.io"
          />
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">The problem with manual uploads</h2>
            <p className="t-body max-w-3xl">
              Traditional approaches fail at scale. Here is why awRAG.io is different.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-4 p-6">
              <div className="flex flex-col gap-2">
                <p className="t-label">Manual uploads</p>
                <h3 className="t-h3">Manual uploads to ChatGPT</h3>
              </div>
              <ul className="flex flex-col gap-2">
                {MANUAL.map((point) => (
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
                <p className="t-label">awRAG.io</p>
                <h3 className="t-h3">awRAG.io Zotero Import</h3>
              </div>
              <ul className="flex flex-col gap-2">
                {WITH_RAG.map((point) => (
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
            <h2 className="t-h2">How Zotero import works</h2>
            <p className="t-body max-w-2xl">
              Four steps to transform your research workflow.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <StepCard
              stepNumber={1}
              icon={BookOpen}
              title="Connect Your Zotero Account"
              description="Sign in to awRAG.io and connect your Zotero account via OAuth. We support both individual and group libraries."
            />
            <StepCard
              stepNumber={2}
              icon={CheckCircle2}
              title="Select Libraries to Import"
              description="Choose which Zotero libraries to import. You can import all libraries or select specific collections to keep your knowledge base organized."
            />
            <StepCard
              stepNumber={3}
              icon={Database}
              title="Automatic Vectorization"
              description="Our system processes your PDFs, extracts text, and creates intelligent vector embeddings using Cohere Embed v4 with 96% compression optimization."
            />
            <StepCard
              stepNumber={4}
              icon={Sparkles}
              title="Query from Any AI Platform"
              description="Your library is now searchable! Use our browser extension to access your research from Claude, ChatGPT, Gemini, Perplexity, or any AI platform."
            />
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">Intelligent vector embeddings vs. simple file storage</h2>
            <p className="t-body max-w-3xl">
              Unlike basic file storage that treats PDFs as static files, awRAG.io
              transforms your research into searchable vector embeddings.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {EMBEDDING_FEATURES.map((feature) => {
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
