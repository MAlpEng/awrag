import type { Metadata } from "next";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { FlowDiagram } from "@/components/how-it-works/FlowDiagram";
import { JsonLd } from "@/components/seo/JsonLd";
import { ArrowRight, BookOpen, PuzzleIcon, Search, Upload, Code2, ShieldCheck, Archive, Check } from "lucide-react";

export const metadata: Metadata = {
  title: "How to Use awRAG.io | Your private knowledge library",
  description: "Import your documents once. Query with powerful AI search from any website. No Big Tech surveillance, no data exploitation.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const howToLd = {
  "@context": "https://schema.org",
  "@type": "HowTo",
  name: "Your Knowledge Library. Anywhere You Work.",
  description:
    "Compose emails in Gmail. Reply in Slack. Write in Google Docs. Research with any AI. One knowledge library, zero vendor lock-in, infinite possibilities.",
  publisher: { "@id": ORG_ID },
  step: [
    {
      "@type": "HowToStep",
      name: "Import Your Knowledge",
      text: "Get your documents into awRAG.io",
    },
    {
      "@type": "HowToStep",
      name: "Manual Upload",
      text: "Upload documents directly in the app. Just navigate to the Upload tab and drag & drop your PDFs, Word documents, or other files.",
    },
    {
      "@type": "HowToStep",
      name: "Zotero Library Import",
      text: "Stop uploading thousands of papers to ChatGPT. Import your entire Zotero library once and query it everywhere with intelligent vector embeddings.",
    },
    {
      "@type": "HowToStep",
      name: "RIS/BibTeX ZIP Import",
      text: "Import literature collections from Mendeley, Citavi, EndNote, and other reference management systems by uploading an exported ZIP file.",
    },
    {
      "@type": "HowToStep",
      name: "Access Your Knowledge",
      text: "Query your library from anywhere",
    },
    {
      "@type": "HowToStep",
      name: "Browser Extension",
      text: "Your AI research assistant on every website. Gmail, Slack, Google Docs, LinkedIn, Jira, and thousands of sites. One extension, infinite possibilities.",
    },
    {
      "@type": "HowToStep",
      name: "App Search Tab",
      text: "Search your knowledge library directly in the awRAG.io app with AI-powered semantic search and instant answers with source citations.",
    },
    {
      "@type": "HowToStep",
      name: "REST API",
      text: "Integrate awRAG.io directly into your applications with our developer-friendly REST API. Query your knowledge programmatically.",
    },
    {
      "@type": "HowToStep",
      name: "OAuth 2.0",
      text: "Secure authentication for third-party integrations. Build apps that access user knowledge libraries with their permission.",
    },
  ],
};

/*
 * Vertrag 2.4/2.5: Feature-Kacheln sind --tile + --edge mit Icon in --ink-2,
 * kein Farbcode je Feature. Der gefuellte CTA dieser Seite steht genau einmal
 * (Abschluss-Sektion); Karten-CTAs sind ghost.
 */
type Step = {
  icon: LucideIcon;
  title: string;
  text: string;
  points: string[];
  href?: string;
  cta?: string;
};

const IMPORT_STEPS: Step[] = [
  {
    icon: Upload,
    title: "Manual Upload",
    text: "Upload documents directly in the app. Just navigate to the Upload tab and drag & drop your PDFs, Word documents, or other files.",
    points: [
      "Drag & drop file upload",
      "Multiple file formats supported",
      "Simple and straightforward",
      "Swiss data storage (SOC 2 certified)",
    ],
    href: "/app/upload",
    cta: "Go to Upload Tab",
  },
  {
    icon: BookOpen,
    title: "Zotero Library Import",
    text: "Stop uploading thousands of papers to ChatGPT. Import your entire Zotero library once and query it everywhere with intelligent vector embeddings.",
    points: [
      "One-click import from Zotero",
      "Semantic search across 100+ languages",
      "Query 10,000+ papers without context limits",
      "Swiss data storage (SOC 2 certified)",
    ],
    href: "/how-to-use/zotero-import",
    cta: "Learn How Zotero Import Works",
  },
  {
    icon: Archive,
    title: "RIS/BibTeX ZIP Import",
    text: "Import literature collections from Mendeley, Citavi, EndNote, and other reference management systems by uploading an exported ZIP file.",
    points: [
      "Support for RIS and BibTeX formats",
      "Import from multiple reference managers",
      "Batch upload with ZIP export",
      "Swiss data storage (SOC 2 certified)",
    ],
    href: "/how-to-use/zip-import",
    cta: "Start ZIP Import",
  },
];

const ACCESS_STEPS: Step[] = [
  {
    icon: PuzzleIcon,
    title: "Browser Extension",
    text: "Your AI research assistant on every website. Gmail, Slack, Google Docs, LinkedIn, Jira, and thousands of sites. One extension, infinite possibilities.",
    points: [
      "AI-powered side panel on any website",
      "Copy answers in any format: rich text or markdown",
      "Every answer from your own sources, with citations",
      "Smarter retrieval with intent-aware query expansion",
    ],
    href: "/how-to-use/browser-extension",
    cta: "Try the Extension",
  },
  {
    icon: Search,
    title: "App Search Tab",
    text: "Search your knowledge library directly in the awRAG.io app with AI-powered semantic search and instant answers with source citations.",
    points: [
      "AI-powered semantic search",
      "Instant answers with source citations",
      "Search across all your documents",
      "No browser extension needed",
    ],
    href: "/app/search",
    cta: "Learn How App Search Works",
  },
  {
    icon: Code2,
    title: "REST API",
    text: "Integrate awRAG.io directly into your applications with our developer-friendly REST API. Query your knowledge programmatically.",
    points: [
      "Full programmatic access",
      "RESTful endpoints for all operations",
      "Comprehensive API documentation",
      "Rate limiting and usage tracking",
    ],
  },
  {
    icon: ShieldCheck,
    title: "OAuth 2.0",
    text: "Secure authentication for third-party integrations. Build apps that access user knowledge libraries with their permission.",
    points: [
      "Industry-standard OAuth 2.0 flow",
      "Secure token-based authentication",
      "Granular permission scopes",
      "Perfect for integrations",
    ],
  },
];

function StepCard({ step }: { step: Step }) {
  const Icon = step.icon;
  return (
    <Card className="flex flex-col gap-4 p-6">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
        <Icon className="h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.75} />
      </span>

      <div className="flex flex-col gap-2">
        <h3 className="t-h3">{step.title}</h3>
        <p className="t-small">{step.text}</p>
      </div>

      <ul className="flex flex-col gap-2">
        {step.points.map((point) => (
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

      {step.href && step.cta ? (
        <Button asChild variant="ghost" className="mt-auto justify-start px-0">
          <Link href={step.href}>
            {step.cta}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      ) : null}
    </Card>
  );
}

function SectionHead({ label, title, text }: { label: string; title: string; text: string }) {
  return (
    <div className="mb-10 flex flex-col gap-3">
      <p className="t-label">{label}</p>
      <h2 className="t-h2">{title}</h2>
      <p className="t-body max-w-2xl">{text}</p>
    </div>
  );
}

export default function Page() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={howToLd} />
      <Header />

      <section className="px-6 pt-20 pb-10">
        <div className="container mx-auto flex max-w-5xl flex-col gap-4">
          <p className="t-label">How to use awRAG.io</p>
          <h1 className="t-h1">
            Your knowledge library.{" "}
            <span className="text-[var(--accent-text)]">Anywhere you work.</span>
          </h1>
          <p className="t-lead max-w-3xl">
            Your knowledge library. Your rules. Anywhere you work. No Big Tech
            surveillance, no data exploitation, just powerful AI search on your terms.
          </p>
        </div>
      </section>

      <section className="px-6 py-8">
        <div className="container mx-auto max-w-6xl">
          <FlowDiagram />
        </div>
      </section>

      <section id="import-section" className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <SectionHead
            label="Step 1: Import"
            title="Import your knowledge"
            text="Get your documents into awRAG.io."
          />
          <div className="grid gap-4 md:grid-cols-2">
            {IMPORT_STEPS.map((step) => (
              <StepCard key={step.title} step={step} />
            ))}
          </div>
        </div>
      </section>

      <section id="access-section" className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <SectionHead
            label="Step 2: Access"
            title="Access your knowledge"
            text="Query your library from anywhere."
          />
          <div className="grid gap-4 md:grid-cols-2">
            {ACCESS_STEPS.map((step) => (
              <StepCard key={step.title} step={step} />
            ))}
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto flex max-w-4xl flex-col gap-4">
          <h2 className="t-h2">Import once, query anywhere</h2>
          <p className="t-body max-w-2xl">
            Import your knowledge once, then query it from any AI client. That is
            the point of awRAG.io.
          </p>

          <div className="mt-4 flex flex-col items-start gap-3 md:flex-row">
            <Button asChild>
              <Link href="/app/import/zotero">
                Start Importing from Zotero
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/signup">Create Account</Link>
            </Button>
          </div>

          <p className="t-small pt-2">No credit card required. Free tier available.</p>
        </div>
      </section>

      <Footer />
    </div>
  );
}
