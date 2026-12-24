import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StepCard } from "@/components/how-it-works/StepCard";
import { YouTubeEmbed } from "@/components/how-it-works/YouTubeEmbed";
import {
  PuzzleIcon,
  Download,
  Key,
  MousePointerClick,
  Sparkles,
  Shield,
  Zap,
  Globe,
  Check,
  X,
} from "lucide-react";

export default function BrowserExtensionSetupGuidePage() {
  return (
    <div className="min-h-screen">
      <section className="relative overflow-hidden pt-8 pb-20 px-6">
        <div className="container mx-auto max-w-5xl text-center space-y-8 relative z-10">
          <Badge variant="secondary" className="mb-4 gap-2 px-4 py-2 t-caption leading-[20px] font-semibold">
            <PuzzleIcon className="h-4 w-4" strokeWidth={1.8} />
            Extension Reimagined
          </Badge>

          <h1 className="t-display-1 text-[var(--ink)]">
            Your Intelligent Librarian
            <br />
            <span className="text-[var(--accent-text)]">On Every Website</span>
          </h1>

          <p className="mx-auto max-w-3xl t-lead text-[var(--ink-2)]">
            Compose emails in Gmail. Reply in Slack. Write in Google Docs. Research with any AI. One extension, infinite possibilities.
          </p>

          <div className="flex flex-col items-center justify-center gap-4 pt-8 sm:flex-row">
            <Link href="/app/downloads">
              <Button size="lg">
                Install the Extension
                <Download className="w-5 h-5" strokeWidth={1.8} />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-5xl space-y-12">
          <div className="text-center space-y-4">
            <h2 className="t-h2 text-[var(--ink)]">
              See It in Action
            </h2>
            <p className="t-body leading-[26px] text-[var(--ink-2)]">
              See how the extension works on Gmail, Slack, Google Docs, and more
            </p>
          </div>

          <div className="space-y-8">
            <img
              src="/media/BrowserExtension_Step1.jpg"
              alt="Browser Extension Setup - Step 1"
              className="w-full rounded-surface border border-[var(--card-edge)] [box-shadow:var(--inner),var(--shadow-s)]"
            />
            <img
              src="/media/BrowserExtension_Step2.jpg"
              alt="Browser Extension Setup - Step 2"
              className="w-full rounded-surface border border-[var(--card-edge)] [box-shadow:var(--inner),var(--shadow-s)]"
            />
            <img
              src="/media/BrowserExtension_Step3.jpg"
              alt="Browser Extension Setup - Step 3"
              className="w-full rounded-surface border border-[var(--card-edge)] [box-shadow:var(--inner),var(--shadow-s)]"
            />
          </div>

          <YouTubeEmbed
            videoId="agsTnigowcw"
            title="awRAG.io Browser Extension - Installation and Usage Tutorial"
          />
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-16 text-center space-y-4">
            <h2 className="t-h2 text-[var(--ink)]">
              Stop Context-Switching Between Tools
            </h2>
            <p className="mx-auto max-w-3xl t-body leading-[26px] text-[var(--ink-2)]">
              Your knowledge should follow you wherever you work, not just inside
              one AI chat window. Here is how awRAG.io changes that.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <Card className="space-y-4 border-[var(--card-edge)] bg-[var(--danger-soft)] p-8">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-control bg-[var(--card)] text-[var(--danger-text)]">
                  <X className="h-5 w-5" strokeWidth={2} />
                </span>
                <h3 className="t-h3 font-semibold leading-[30px] tracking-[-.012em] text-[var(--danger-text)]">
                  Without awRAG
                </h3>
              </div>
              <ul className="space-y-3 t-small leading-[22px] text-[var(--ink-2)]">
                <li className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-pill bg-[var(--ink-3)]" />
                  <span>AI answers are generic, disconnected from your documents and notes</span>
                </li>
                <li className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-pill bg-[var(--ink-3)]" />
                  <span>You paste full-document context into chats, hitting token limits</span>
                </li>
                <li className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-pill bg-[var(--ink-3)]" />
                  <span>Research requires constant tab-switching between tools</span>
                </li>
                <li className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-pill bg-[var(--ink-3)]" />
                  <span>Your knowledge is scattered across apps with no single source of truth</span>
                </li>
                <li className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-pill bg-[var(--ink-3)]" />
                  <span>Every email, doc, or reply is written without your reference material</span>
                </li>
              </ul>
            </Card>

            <Card className="space-y-4 border-[var(--card-edge)] bg-[var(--success-soft)] p-8">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-control bg-[var(--card)] text-[var(--success-text)]">
                  <Check className="h-5 w-5" strokeWidth={2} />
                </span>
                <h3 className="t-h3 font-semibold leading-[30px] tracking-[-.012em] text-[var(--success-text)]">
                  awRAG.io Extension
                </h3>
              </div>
              <ul className="space-y-3 t-small leading-[22px] text-[var(--ink-2)]">
                <li className="flex items-start gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" strokeWidth={2} />
                  <span>AI-powered side panel works on Gmail, Slack, Google Docs, LinkedIn, and more</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" strokeWidth={2} />
                  <span>Copy richly formatted answers directly into any tool you are using</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" strokeWidth={2} />
                  <span>One knowledge library accessible from every website you work on</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" strokeWidth={2} />
                  <span>Answers are built only from your own documents, each with its citation</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" strokeWidth={2} />
                  <span>Smarter retrieval delivers relevant, complete results with less noise</span>
                </li>
              </ul>
            </Card>
          </div>
        </div>
      </section>

      <section className="px-6 py-20">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-16 text-center space-y-4">
            <h2 className="t-h2 text-[var(--ink)]">
              How the Extension Works
            </h2>
            <p className="mx-auto max-w-2xl t-body leading-[26px] text-[var(--ink-2)]">
              Open your AI research assistant on any website
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <StepCard
              stepNumber={1}
              icon={Download}
              title="Install the Extension"
              description="Download from our Downloads page and install to Chrome or Firefox. Quick setup, no account needed beyond your awRAG.io login."
              accentColor="blue"
            />

            <StepCard
              stepNumber={2}
              icon={Key}
              title="Sign in with API Key"
              description="Get your API key from awRAG.io settings and sign in to the extension. Your API key is stored locally in your browser only."
              accentColor="purple"
            />

            <StepCard
              stepNumber={3}
              icon={Globe}
              title="Open Any Website"
              description="Navigate to Gmail, Slack, Google Docs, LinkedIn, an AI platform, or any site where you need your knowledge at hand."
              accentColor="blue"
            />

            <StepCard
              stepNumber={4}
              icon={MousePointerClick}
              title="Ask a Question in the Side Panel"
              description="Click the floating awRAG button or use Ctrl+Shift+L to open the side panel. Type your question and get a richly formatted answer from your documents."
              accentColor="purple"
            />

            <StepCard
              stepNumber={5}
              icon={Sparkles}
              title="Copy Into Any Tool"
              description="Copy your answer as formatted text for Gmail, Docs, and Word, or as raw markdown for developers. Paste directly into whatever you're working on."
              accentColor="blue"
            />
          </div>
        </div>
      </section>

      <section className="px-6 py-20">
        <div className="container mx-auto max-w-6xl">
          <div className="mb-16 text-center space-y-4">
            <h2 className="t-h2 text-[var(--ink)]">
              Key Features
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="space-y-4 p-6 transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
              <span className="flex h-12 w-12 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
                <Globe className="w-6 h-6" strokeWidth={1.8} />
              </span>
              <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">Works Everywhere</h3>
              <p className="t-small leading-[22px] text-[var(--ink-2)]">
                Gmail, Slack, Google Docs, LinkedIn, Jira, Notion, and thousands
                of websites. Your knowledge follows you everywhere.
              </p>
            </Card>

            <Card className="space-y-4 p-6 transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
              <span className="flex h-12 w-12 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
                <Shield className="w-6 h-6" strokeWidth={1.8} />
              </span>
              <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">Your Data Stays Yours</h3>
              <p className="t-small leading-[22px] text-[var(--ink-2)]">
                API key stored locally in your browser. SOC 2 security standards.
                EU data residency.
              </p>
            </Card>

            <Card className="space-y-4 p-6 transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
              <span className="flex h-12 w-12 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
                <Zap className="w-6 h-6" strokeWidth={1.8} />
              </span>
              <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">Smarter Retrieval</h3>
              <p className="t-small leading-[22px] text-[var(--ink-2)]">
                Intent-aware query expansion and two-stage hierarchical retrieval.
                More relevant, more complete, less noise.
              </p>
            </Card>

            <Card className="space-y-4 p-6 transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
              <span className="flex h-12 w-12 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
                <MousePointerClick className="w-6 h-6" strokeWidth={1.8} />
              </span>
              <h3 className="t-h4 font-semibold leading-[26px] tracking-[-.008em]">Copy Any Format</h3>
              <p className="t-small leading-[22px] text-[var(--ink-2)]">
                Copy as formatted text for Google Docs and Word, or as raw markdown
                for developers and technical writing.
              </p>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
