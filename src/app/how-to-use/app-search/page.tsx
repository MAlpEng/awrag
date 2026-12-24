import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { StepCard } from "@/components/how-it-works/StepCard";
import {
  ArrowRight,
  ArrowLeft,
  Search,
  Upload,
  MousePointerClick,
  FileText,
  Check,
  Minus,
  Brain,
  Globe,
  Zap,
} from "lucide-react";

export const metadata: Metadata = {
  title: "App Search | awRAG.io",
  description: "Search your document library with AI-powered semantic search and cited answers.",
};

/*
 * Vertrag 2.5: keine Sektions- oder Kartenfuellung, keine Gradient-Kacheln,
 * Feature-Icons in --ink-2. Unterschiede tragen Icon und Text, nicht die Farbe.
 */
const COMPARISON = [
  {
    label: "Keyword search",
    title: "Traditional keyword search",
    icon: Minus,
    iconClass: "text-[var(--ink-3)]",
    points: [
      "Only finds exact keyword matches",
      "Misses relevant documents with different terminology",
      "Requires manual reading of all results",
      "No understanding of context or meaning",
      "Time-consuming and inefficient",
    ],
  },
  {
    label: "awRAG.io",
    title: "awRAG.io AI search",
    icon: Check,
    iconClass: "text-[var(--success)]",
    points: [
      "Understands meaning and context, not just keywords",
      "Finds relevant documents even with different terminology",
      "Generates AI answers with source citations",
      "Semantic search across 100+ languages",
      "Instant insights without manual reading",
    ],
  },
];

const FEATURES = [
  {
    icon: Brain,
    title: "Semantic Search",
    text: "AI understands meaning and context, not just exact keyword matches. Find relevant documents intelligently.",
  },
  {
    icon: FileText,
    title: "Source Citations",
    text: "Every AI answer includes clickable source citations. Verify information and explore original documents.",
  },
  {
    icon: Globe,
    title: "Multi-Language",
    text: "Search across documents in 100+ languages. AI translates and finds relevant content automatically.",
  },
  {
    icon: Zap,
    title: "Instant Results",
    text: "Get comprehensive answers in seconds. No manual reading or document searching required.",
  },
];

const SCREENSHOTS = [
  "Navigate to Search tab",
  "Type your question",
  "Get AI answers with citations",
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
          <p className="t-label">App Search</p>
          <h1 className="t-h1">
            Search your knowledge library{" "}
            <span className="text-[var(--accent-text)]">directly in the app</span>
          </h1>
          <p className="t-lead max-w-3xl">
            Use the awRAG.io app search tab to query your entire document library with
            AI-powered semantic search and get instant answers with source citations.
          </p>

          <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row">
            <Button asChild>
              <Link href="/app/search">
                Try App Search Now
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
        <div className="container mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">Manual search vs. AI-powered search</h2>
            <p className="t-body max-w-3xl">
              Traditional keyword search is limited. AI semantic search understands meaning.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {COMPARISON.map((side) => {
              const Icon = side.icon;
              return (
                <Card key={side.title} className="flex flex-col gap-4 p-6">
                  <div className="flex flex-col gap-2">
                    <p className="t-label">{side.label}</p>
                    <h3 className="t-h3">{side.title}</h3>
                  </div>
                  <ul className="flex flex-col gap-2">
                    {side.points.map((point) => (
                      <li key={point} className="t-small flex items-start gap-2">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${side.iconClass}`}
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">How app search works</h2>
            <p className="t-body max-w-2xl">
              Four steps to AI-powered knowledge discovery.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <StepCard
              stepNumber={1}
              icon={Upload}
              title="Upload Your Documents"
              description="Upload PDFs, Word documents, Excel files, Markdown, or import from Zotero. awRAG.io processes and vectorizes your documents automatically."
            />
            <StepCard
              stepNumber={2}
              icon={MousePointerClick}
              title="Navigate to Search Tab"
              description="Go to the Search tab in the awRAG.io app. Your entire knowledge library is ready to be queried with AI-powered semantic search."
            />
            <StepCard
              stepNumber={3}
              icon={Search}
              title="Type Your Question"
              description="Ask questions in natural language. No need for exact keywords - the AI understands meaning and context across all your documents."
            />
            <StepCard
              stepNumber={4}
              icon={FileText}
              title="Get AI Answers with Citations"
              description="Receive comprehensive AI-generated answers with source citations. Click citations to view original documents and verify information."
            />
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-5xl">
          <div className="mb-10 flex flex-col gap-3">
            <h2 className="t-h2">See it in action</h2>
            <p className="t-body">Watch how the app search tab works.</p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {SCREENSHOTS.map((caption) => (
              <Card key={caption} className="flex flex-col gap-3 p-4">
                <div className="flex aspect-video items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                  <p className="t-caption">Screenshot</p>
                </div>
                <p className="t-caption">{caption}</p>
              </Card>
            ))}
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

      <section className="px-6 py-16">
        <div className="container mx-auto flex max-w-4xl flex-col gap-4">
          <h2 className="t-h2">Ready to try AI-powered search?</h2>
          <p className="t-body max-w-2xl">
            Upload your documents and start searching with AI semantic search.
            Get instant answers with source citations.
          </p>

          <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row">
            <Button asChild>
              <Link href="/app/search">
                Try App Search Now
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/how-it-works/browser-extension">
                Learn About Browser Extension
              </Link>
            </Button>
          </div>

          <p className="t-small pt-2">
            No credit card required. Free tier available. Swiss data infrastructure.
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
}
