import * as React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/homepage/Section";
import { ExtensionMock } from "@/components/homepage/ExtensionMock";
import { Sparkles, Shield, Zap, Lock, Globe, PanelRight, Copy, Brain, ArrowRight, PuzzleIcon, Check } from "lucide-react";
import Link from "next/link";

interface ConnectAIContentProps {
  variant: 'landing' | 'dedicated';
}

const panelFeatures = [
  {
    icon: PanelRight,
    title: "Librarian in your side panel",
    description:
      "Talk to your library, or let it surface the one paper a folder search would never find. Every answer names the file and the passage it came from.",
    badge: "New",
  },
  {
    icon: Copy,
    title: "Copy any format",
    description:
      "Copy as formatted text for Google Docs and Word, or as raw markdown for developers and technical writing.",
  },
  {
    icon: Shield,
    title: "Answers from your sources",
    description:
      "Answers come only from your own documents, and every claim cites the document and passage it came from.",
    badge: "Sources",
  },
  {
    icon: Brain,
    title: "Smarter retrieval",
    description:
      "Retrieval-augmented generation over your own corpus: ask in natural language, and two-stage retrieval finds the passages, not just keywords.",
    badge: "Under the Hood",
  },
];

const flowSteps = [
  {
    icon: Globe,
    title: "Everywhere you work",
    description:
      "Your documents accessible from Gmail, Slack, Google Docs, LinkedIn, Jira, Notion, without anyone scanning or selling your files.",
  },
  {
    icon: Lock,
    title: "Your data stays yours",
    description:
      "API key stored locally in your browser. We never scan, sell, or train AI on your files. SOC 2 security standards. EU-served.",
  },
  {
    icon: Zap,
    title: "Smarter than ever",
    description:
      "Intent-aware retrieval with two-stage hierarchical search. Results are more relevant, more complete, and less noisy.",
  },
];

export function ConnectAIContent({ variant }: ConnectAIContentProps) {
  if (variant === 'landing') {
    return (
      <>
      <Section id="extension" className="sec-xm">
          {/* v8 (docs/design/extension-section-v8): Satz in fester Spalte (max 520),
              Figur in fester Spalte (440) im Hochformat des Originals, beide auf
              gleicher Oberkante. Die drei Freigabepunkte halten die Spalte auf
              Panelhoehe — Restluft je 50 px. */}
          <div className="xm-split">
            <div className="xm-copy">
              <h2 className="t-h2">Your library on every website</h2>
              <h3 className="t-h4">
                Ask in plain words, and awRAG finds the passage among your files that answers, with
                the citation.
              </h3>
              <ul className="xm-facts">
                <li>
                  <Check className="xm-tick" strokeWidth={2.4} aria-hidden="true" />
                  Works inside Gmail, Slack, Google Docs, LinkedIn, Jira and Notion
                </li>
                <li>
                  <Check className="xm-tick" strokeWidth={2.4} aria-hidden="true" />
                  Answers come only from your own documents
                </li>
                <li>
                  <Check className="xm-tick" strokeWidth={2.4} aria-hidden="true" />
                  API key stays in your browser, files never leave the EU
                </li>
              </ul>
              <div className="xm-cta-row">
                <Link href="/app/downloads">
                  <Button size="lg">
                    Install extension
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <span className="xm-cta-note">Chrome and Firefox, free plan</span>
              </div>
            </div>

            <figure className="xm-plot">
              <ExtensionMock />
            </figure>
          </div>
      </Section>

      {/* Eigene Sektion fuer die vier Feature-Karten: 2 x 2 mit Icon links, damit
          Titel und Fliesstext gross bleiben (v8). Kein Badge mehr — die drei
          Etiketten mischten Status, Kategorie und Technik und rissen in Karte 2
          ein 58-px-Loch auf. */}
      <Section id="extension-cards" className="sec-xm-cards">
          <div className="flex flex-col gap-6 pb-8 md:flex-row md:items-end md:justify-between">
            <div className="max-w-[52ch]">
              <h2 className="t-h3">How it works</h2>
              <p className="t-body mt-3">
                One side panel, on the sites you already work in. Answers come from your own
                documents, and every one names the passage it cites.
              </p>
            </div>
            <Link href="/app/downloads">
              <Button variant="outline" size="lg" className="whitespace-nowrap">
                Install extension
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div className="grid gap-[var(--grid-gap)] md:grid-cols-2">
            {panelFeatures.map((feature) => {
              const Icon = feature.icon;
              return (
                <Card
                  key={feature.title}
                  className="flex h-full items-start gap-6 p-8 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]"
                >
                  <div className="flex h-14 w-14 flex-none items-center justify-center rounded-[16px] border border-[var(--edge)] bg-[var(--tile)]">
                    <Icon className="h-[26px] w-[26px] text-[var(--ink-2)]" strokeWidth={1.7} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="xf-title">{feature.title}</h3>
                    <p className="t-body mt-2.5 max-w-[44ch]">{feature.description}</p>
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="mt-14 grid gap-8 border-t border-[var(--card-edge)] pt-10 md:grid-cols-3">
            {flowSteps.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.title} className="flex flex-col gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                    <Icon className="h-5 w-5 text-[var(--ink-2)]" />
                  </div>
                  <h4 className="xf-steptitle">{step.title}</h4>
                  <p className="t-body">{step.description}</p>
                </div>
              );
            })}
          </div>

          {/* Einstieg zum Agenten-Anschluss (Karte #787): die Extension ist der
              Weg in fremde Webseiten, /connect der Weg in fremde Agenten. Bewusst
              ein Band in dieser Sektion statt einer eigenen Sektion mit eigenem
              Kopf; Kontur-CTA, weil "Install extension" oben schon der eine
              gefuellte Fleck dieser Sektion ist. */}
          <div className="mt-14 flex flex-col gap-6 rounded-surface border border-[var(--card-edge)] bg-[var(--surface)] p-8 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 max-w-[56ch]">
              <h3 className="t-h3">Agents search the same library</h3>
              <p className="t-body mt-2">
                Claude Code, Cursor, n8n or any MCP client: one endpoint and one API key point at
                the documents already in your library.
              </p>
            </div>
            <Link href="/connect" className="flex-shrink-0">
              <Button variant="outline" size="lg" className="whitespace-nowrap">
                Connect your agent
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
      </Section>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <div className="space-y-4 text-center">
        <h1 className="t-h1">Connect your AI assistant</h1>
        <p className="t-lead">Simple steps to use awRAG with ChatGPT, Claude, Gemini, or Laiers</p>
      </div>

      <Card className="p-6 md:p-8">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
              <PuzzleIcon className="h-7 w-7 text-[var(--ink-2)]" />
            </div>
            <div>
              <h2 className="t-h3">
                <a href="https://awrag.io/how-to-use/browser-extension" className="hover:underline">
                  Browser Extension
                </a>
              </h2>
              <p className="t-caption mt-1">Universal AI platform compatibility</p>
            </div>
          </div>

          <p className="t-body-s text-[var(--ink)]">
            Access your knowledge library from any AI platform (Claude, ChatGPT, Gemini, Perplexity,
            and more). Break free from vendor lock-in.
          </p>

          <div className="space-y-4 rounded-surface border border-[var(--card-hair)] bg-[var(--row)] p-6">
            <h3 className="t-h4">
              How to connect{" "}
              <a
                href="https://awrag.io/how-to-use/browser-extension"
                className="text-[var(--accent-text)] hover:underline"
              >
                click here to learn more
              </a>
            </h3>
            <ol className="space-y-3">
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">1</Badge>
                <span className="t-body-s">
                  Install extension from <strong className="text-[var(--ink)]">Chrome Web Store</strong> or{" "}
                  <strong className="text-[var(--ink)]">Firefox Add-ons</strong>
                </span>
              </li>
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">2</Badge>
                <span className="t-body-s">
                  Enter your <strong className="text-[var(--ink)]">awRAG.io API key</strong> in extension settings
                </span>
              </li>
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">3</Badge>
                <span className="t-body-s">
                  Click the toolbar button or use{" "}
                  <strong className="text-[var(--ink)]">Ctrl+Shift+L</strong> on any AI platform
                </span>
              </li>
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">4</Badge>
                <span className="t-body-s">
                  Extension searches your library and inserts context automatically
                </span>
              </li>
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">5</Badge>
                <span className="t-body-s">Get enhanced AI responses with your documents</span>
              </li>
            </ol>
          </div>

          <div className="rounded-surface border border-[var(--card-hair)] bg-[var(--tile)] p-4">
            <p className="t-caption">
              <strong className="text-[var(--ink)]">Universal compatibility:</strong> works on all AI
              platforms, not limited to specific providers. Your knowledge base travels with you
              across Claude.ai, ChatGPT, Perplexity, Gemini, and any future AI platform.
            </p>
          </div>
        </div>
      </Card>

      <Card className="p-6 md:p-8">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
              <Sparkles className="h-7 w-7 text-[var(--ink-2)]" />
            </div>
            <div>
              <h2 className="t-h3">Laiers.ai</h2>
              <p className="t-caption mt-1">Most advanced human-AI interaction platform</p>
            </div>
          </div>

          <div className="space-y-4 rounded-surface border border-[var(--card-hair)] bg-[var(--row)] p-6">
            <h3 className="t-h4">How to connect</h3>
            <ol className="space-y-3">
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">1</Badge>
                <span className="t-body-s">
                  Go to <strong className="text-[var(--ink)]">Laiers, Settings, Integrations</strong>
                </span>
              </li>
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">2</Badge>
                <span className="t-body-s">
                  Click <strong className="text-[var(--ink)]">&quot;Connect awRAG&quot;</strong>
                </span>
              </li>
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">3</Badge>
                <span className="t-body-s">Authorize with your awRAG account</span>
              </li>
              <li className="flex gap-3">
                <Badge variant="secondary" className="flex-shrink-0">4</Badge>
                <span className="t-body-s">Start using your documents in Laiers conversations</span>
              </li>
            </ol>
          </div>

          <div className="rounded-surface border border-[var(--card-hair)] bg-[var(--tile)] p-4">
            <p className="t-caption">
              <strong className="text-[var(--ink)]">Why Laiers and awRAG:</strong> Laiers offers
              sophisticated AI interaction with branching conversations and multi-model support.
              Your awRAG documents work with Laiers&apos; advanced features.
            </p>
          </div>
        </div>
      </Card>

      <div className="rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
        <h3 className="t-h4 mb-3 flex items-center gap-2">
          <Shield className="h-5 w-5 text-[var(--ink-2)]" />
          Your documents are safe
        </h3>
        <p className="t-body-s mb-4">
          All connections use secure OAuth 2.0 or API keys. Your documents are protected with
          enterprise-grade security and SOC 2-compliant audit logging.
        </p>
        <p className="t-body-s">
          You control which AI assistants can access your documents. You can disconnect anytime
          from awRAG Settings.
        </p>
      </div>
    </div>
  );
}
