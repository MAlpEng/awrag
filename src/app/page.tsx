import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { DataLocationVerification } from "@/components/legal/DataLocationVerification";
import { TechnologyContent } from "@/components/content/TechnologyContent";
import { ConnectAIContent } from "@/components/content/ConnectAIContent";
import { ArrowRight, Check, Github, Sparkles, Lock, Library, Search, Upload as UploadIcon, Play } from "lucide-react";
import { UseCasesSection } from "@/components/content/UseCasesSection";
import { JsonLd } from "@/components/seo/JsonLd";
import { ComparisonTable } from "@/components/homepage/ComparisonTable";
import { HeroFilm } from "@/components/homepage/HeroFilm";
import { Section, SectionHead } from "@/components/homepage/Section";
import { StatsBand } from "@/components/homepage/StatsBand";
import { LandingTilt } from "@/app/landing-scroll";

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;
const REPO_URL = "https://github.com/MAlpEng/awrag";

const homepageLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "awRAG",
  applicationCategory: "Knowledge Management",
  operatingSystem: "Web, Browser Extension, Docker",
  url: SITE_URL,
  sameAs: [REPO_URL],
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
  publisher: { "@id": ORG_ID },
  offers: [
    {
      "@type": "Offer",
      name: "Self-hosted",
      price: "0",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/self-host`,
    },
    {
      "@type": "Offer",
      name: "Starter",
      price: "0",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/signup`,
    },
    {
      "@type": "Offer",
      name: "Pro",
      price: "5",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/signup?plan=professional`,
    },
    {
      "@type": "Offer",
      name: "Pro Plus",
      price: "15",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/signup?plan=team`,
    },
  ],
};

// Vorschau der drei Shorts auf der Landingpage (Variante C, siehe
// docs/landing-see-it-used-decision.md). Poster und Werte identisch mit /see-it-used.
const landingShorts = [
  {
    poster: "/media/see-it-used/extension-showcase.webp",
    title: "A private alternative to Google Drive",
    duration: "1:12",
  },
  {
    poster: "/media/see-it-used/browser-extension-in-action.webp",
    title: "Your documents inside Gemini",
    duration: "1:48",
  },
  {
    poster: "/media/see-it-used/zotero-import-with-extension.webp",
    title: "From Zotero library to cited answer",
    duration: "1:30",
  },
];

export const metadata: Metadata = {
  title: "awRAG.io | Open-source knowledge engine for your documents",
  description: "An open-source, self-hostable knowledge and search engine. Upload your documents once, get cited answers in any AI tool. Run it on your own hardware under AGPL-3.0, or let us run it in the EU.",
};

export default function Page() {
  return (
    <div className="min-h-screen bg-background">
      <JsonLd data={homepageLd} />
      <Header />
      {/* Welle 5: --tilt folgt dem Scroll (26deg -> 0deg ueber eine Viewport-Hoehe) */}
      <LandingTilt />

      {/* Hero (Open-Source-Ausrichtung, 22.12.2026): Text oben, getiltetes
          Markup-Mockup darunter. Papier + Punkt-Raster, kein Foto, kein Glow,
          kein Gradient, kein Fenster-Chrome. */}
      <section className="hero">
        <div className="hero-in">
          <div className="hero-txt">
            {/* H1 = die Zeile aus 2baf71b (der Fassung, die der Auftraggeber
                besser findet): sie sagt WAS das Produkt ist und WOFUER.
                Kein Akzentwort in der H1 — die Farbe tragen die Badges und
                der CTA, sonst konkurrieren drei Akzente im ersten Viewport. */}
            <h1 className="t-display-1">The search engine for your own documents.</h1>

            <p className="t-lead">
              Your papers, books, notes. One question away, answered with citations, wherever you
              work.
            </p>

            {/* Die fuenf Woerter, die die Position tragen (Crossposter-Muster:
                rechteckige Mikro-Badges direkt im Hero). AGPL-3.0 allein im
                Signal-Ton. */}
            <ul className="hero-tags" aria-label="What awRAG is">
              <li className="hero-tag">Open source</li>
              <li className="hero-tag">Self-hostable</li>
              <li className="hero-tag">AI search</li>
              <li className="hero-tag">Cited answers</li>
              <li className="hero-tag is-sig">AGPL-3.0</li>
            </ul>

            {/* Ein gefuellter CTA, der zweite ist sekundaer und traegt kein Icon (3.5) */}
            <div className="hero-act">
              <Link href="/signup">
                <Button>Create Account</Button>
              </Link>
              <Link href="/self-host">
                <Button variant="secondary">Self-host it</Button>
              </Link>
            </div>

            {/* Der Agenten-Anschluss im ersten Viewport (Karte t_e8adf55c):
                Textlink, kein dritter Button — der gefuellte Fleck bleibt
                "Create Account", der sekundaere bleibt "Self-host it".
                Kein Akzentton: im ersten Viewport tragen ihn schon der
                AGPL-Badge und der CTA (drei Akzente konkurrieren sonst).
                Gleiche Beschriftung wie die H1 von /connect. */}
            <Link
              href="/connect"
              className="group inline-flex items-center gap-1.5 text-[var(--ink)] transition-colors [transition-duration:var(--dur-1)] hover:text-[var(--accent-text)]"
            >
              <span className="t-body-s font-medium group-hover:underline group-hover:underline-offset-4">
                Connect your agent
              </span>
              <ArrowRight aria-hidden="true" className="h-4 w-4 text-[var(--ink-2)] group-hover:text-[var(--accent-text)]" />
            </Link>
          </div>

          {/* Stage (Perspektive) -> Tilt (eine Rotation) -> Rahmen -> Medienbereich.
              Der Medienbereich traegt den gerenderten Hero-Film (HeroFilm):
              Tilt 26deg -> 0deg ueber 0.2 vh, dann scrubbt die Geste den Film
              (useHeroScrub), am Filmende laeuft die Seite normal weiter. */}
          <div className="product-stage">
            <div className="product-tilt">
              <div className="product-frame">
                <div className="product-media film-stage">
                  <HeroFilm />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Extension (Karte: "Extension-Sektion direkt nach Hero"): steht als
          erste Sektion unter dem Hero, vor Mission, Demos, Feature-Grid,
          Kennzahlen und Preisen. Genau einmal auf der Seite. */}
      <ConnectAIContent variant="landing" />

      {/* Mission Statement, one 2-px mark per section, no gradient rules */}
      <Section id="our-mission">
        <div className="rounded-surface border-l-2 border-[var(--accent-line)] p-6 pl-8 md:p-12 md:pl-12">
          <h2 className="t-section mb-3">The Mission</h2>
          <h3 className="t-h3 mb-3 text-[var(--ink)]">
            A privacy-first knowledge library for everyone
          </h3>
          <p className="t-lead mb-8 max-w-2xl">
            The code is public and the whole stack runs on your own hardware, so privacy does not
            rest on trusting us.
          </p>
          <div className="grid grid-cols-1 gap-[var(--grid-gap)] md:grid-cols-3">
              {/* Layer 1: Storage */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                    <Lock className="h-5 w-5 text-[var(--ink-2)]" />
                  </div>
                  <h3 className="t-h4">Storage</h3>
                </div>
                <p className="t-body-s">
                  <span className="font-medium text-[var(--ink)]">Safely on EU servers.</span>{" "}
                  No AI training on your data. No surveillance. With Google Drive &amp; iCloud, US
                  law applies: government agencies can demand your data without a court order.
                  With awRAG, your data stays in the EU. Never scanned, sold, or handed over.
                </p>
              </div>

              {/* Layer 2: Access */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                    <Library className="h-5 w-5 text-[var(--ink-2)]" />
                  </div>
                  <h3 className="t-h4">Access</h3>
                </div>
                <p className="t-body-s">
                  <span className="font-medium text-[var(--ink)]">Available everywhere you work, not locked in a silo.</span>{" "}
                  Powered by a browser extension. Stop re-uploading your documents across multiple
                  platforms or AI assistants. Your entire knowledge travels with you, ready to use
                  from Gmail, Slack, Docs, or any website or AI assistant.
                </p>
              </div>

              {/* Layer 3: Intelligence */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                    <Search className="h-5 w-5 text-[var(--ink-2)]" />
                  </div>
                  <h3 className="t-h4">Intelligence</h3>
                </div>
                <p className="t-body-s">
                  <span className="font-medium text-[var(--ink)]">Turned into answers, context, and citations, not just retrievable files.</span>{" "}
                  Google Drive, iCloud &amp; Co store bytes. awRAG.io stores meaning. Every document
                  becomes something you can ask, not just something you can open. Ask in plain
                  language. Get cited answers from your own documents, powered by semantic search
                  that understands context, not just file names.
                </p>
              </div>
            </div>
        </div>
      </Section>

      {/* Real Workflows, Vorschau der drei Shorts (Variante C, kein Player) */}
      <Section id="watch-demos" tight>
          {/* Zwei Spalten erst ab 1280 px: darunter bleibt die gestapelte, zentrierte Form,
              sonst schrumpfen die Kacheln auf 174 px. */}
          <div className="grid grid-cols-1 gap-10 xl:grid-cols-[320px_minmax(0,1fr)] xl:items-center xl:gap-16">
            <div className="mx-auto max-w-xl space-y-4 text-center xl:mx-0 xl:max-w-none xl:text-left">
              <Badge variant="secondary">
                <Play className="mr-2 inline h-4 w-4" />
                Real Workflows
              </Badge>
              <h2 id="watch-demos" className="t-section">
                Watch real workflows in under two minutes
              </h2>
              <p className="t-body">
                Three screen recordings: your documents inside Gemini, a Zotero library into awRAG,
                and a cited answer from your own papers.
              </p>
              <Link
                href="/see-it-used"
                className="group inline-flex items-center gap-1.5 t-body-s font-semibold leading-[24px] text-[var(--accent-text)] hover:underline"
              >
                See all six videos
                <ArrowRight className="h-4 w-4 opacity-80 transition-opacity [transition-duration:var(--dur-1)] group-hover:opacity-100" />
              </Link>
            </div>

            <div className="mx-[calc(var(--gutter)*-1)] flex snap-x snap-mandatory gap-4 overflow-x-auto px-[var(--gutter)] pb-1 [scrollbar-width:none] sm:mx-auto sm:grid sm:w-full sm:max-w-[880px] sm:grid-cols-3 sm:gap-8 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
              {landingShorts.map((short) => (
                <Link
                  key={short.poster}
                  href="/see-it-used"
                  aria-label={`${short.title}, ${short.duration}, opens the video page`}
                  className="group w-[240px] shrink-0 snap-start sm:w-auto"
                >
                  <div className="relative aspect-[9/16] overflow-hidden rounded-surface border border-[var(--card-edge)] bg-[var(--tile)] [box-shadow:var(--inner),var(--shadow-s)]">
                    <Image
                      src={short.poster}
                      alt=""
                      fill
                      sizes="(min-width: 1280px) 235px, (min-width: 640px) 30vw, 240px"
                      className="object-cover transition-opacity [transition-duration:var(--dur-2)] group-hover:opacity-90"
                    />
                    <span aria-hidden className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-11 w-11 items-center justify-center rounded-pill border border-[var(--edge-2)] bg-[var(--menu-surface)] transition-colors [transition-duration:var(--dur-1)] group-hover:bg-[var(--glass-3)]">
                        <Play className="ml-0.5 h-4 w-4 text-[var(--ink)]" fill="currentColor" />
                      </span>
                    </span>
                    <span className="t-mono absolute bottom-2 right-2 rounded-tick border border-[var(--edge)] bg-[var(--menu-surface)] px-1.5 py-0.5 text-[var(--ink)]">
                      {short.duration}
                    </span>
                  </div>
                  <h3 className="t-body-s mt-3 min-h-[2.75rem] font-semibold text-[var(--ink)]">
                    {short.title}
                  </h3>
                </Link>
              ))}
            </div>
          </div>
      </Section>
      {/* Knowledge Hub, Feature-Karten: Feature-Grid 7 / 5 / 12 (Spec 02.7) */}
      <Section id="knowledge-hub">
        <SectionHead
          title="Upload, import and search your knowledge from anywhere"
          eyebrow={
            <Badge variant="secondary">
              <Sparkles className="mr-2 inline h-4 w-4" />
              Your Knowledge Hub
            </Badge>
          }
        />

        <div className="fgrid">
          {/* Karte 1: Direct Upload, spannt 7 von 12 */}
          <Link
            href="/app/upload"
            aria-label="Upload your files directly to awRAG"
            className="fcard fcard-7"
          >
            <span className="t-label text-[var(--ink-2)]">Direct Upload</span>
            <h3 className="t-h3">Upload your files directly</h3>
            <p className="t-body-s">
              PDFs, Word docs, presentations, and more, straight to your knowledge hub
            </p>
            <span className="t-body-s mt-auto flex items-center gap-1.5 pt-4 font-semibold text-[var(--accent-text)]">
              <UploadIcon className="h-4 w-4" />
              Upload now
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

            {/* Karte 2: RIS/BibTeX Import, spannt 5 von 12 */}
            <Link
              href="/how-to-use/zip-import"
              aria-label="Learn about RIS/BibTeX library import from Zotero, Mendeley, and other reference managers"
              className="fcard fcard-5"
            >
              <span className="t-label text-[var(--ink-2)]">Reference import</span>
              <h3 className="t-h3">Import your Zotero research library</h3>
              <p className="t-body-s">
                From Zotero, Mendeley, Citavi, EndNote, or any RIS/BibTeX-based reference
                management system
              </p>
              <span className="t-body-s mt-auto flex items-center gap-1.5 pt-4 font-semibold text-[var(--accent-text)]">
                Learn more
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>

            {/* Karte 3: Browser Extension, spannt 12 von 12 */}
            <Link
              href="/how-to-use/browser-extension"
              aria-label="Learn about the awRAG browser extension for Gmail, Slack, Google Docs, and more"
              className="fcard fcard-12"
            >
              <span className="t-label text-[var(--ink-2)]">Browser extension</span>
              <h3 className="t-h3">Your personal librarian on every website</h3>
              <p className="t-body-s">
                Gmail, Slack, Google Docs, LinkedIn and everywhere else you work on the web
              </p>
              <span className="t-body-s mt-auto flex items-center gap-1.5 pt-4 font-semibold text-[var(--accent-text)]">
                Learn more
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
        </div>
      </Section>

      {/* Vergleichstabelle */}
      <ComparisonTable />

      {/* Use Cases */}
      <UseCasesSection />

      {/* Technology */}
      <TechnologyContent variant="landing" />

      {/* Measured Results: Kennzahlen-Band auf --surface, jede Zahl mit Quelle (02.7) */}
      <Section id="measured" tight surface>
        <SectionHead
          id="measured-heading"
          title="Every number on this page is reproducible."
          eyebrow={<Badge variant="secondary">Measured, not promised</Badge>}
          lede="These numbers come from our own evaluation, re-run on every retrieval change: three passes per question, human-labelled question sets, raw results in the repository. December 2026."
        />

        <StatsBand />

        <Link
          href="/benchmark"
          className="mt-6 inline-flex items-center gap-2 t-body-s font-semibold leading-[24px] text-[var(--accent-text)] underline-offset-4 hover:underline"
        >
          How we measure it, and what it does not prove
          <ArrowRight className="h-4 w-4" />
        </Link>
      </Section>

      {/* Two ways to run it (22.12.2026): die neue Ausrichtung in zwei Karten.
          Steht direkt vor den Tarifen, damit "selbst betreiben" und "betreiben
          lassen" als eine Entscheidung gelesen werden, nicht als zwei Produkte. */}
      <Section id="two-ways">
        <SectionHead
          title="Run it on our servers, or on your own."
          eyebrow={
            <Badge variant="secondary">
              <Github className="mr-2 inline h-4 w-4" />
              Open source since 2026
            </Badge>
          }
          lede="One codebase, two ways to run it. The code is on GitHub under AGPL-3.0: the app, the schema, the extension and the embedding service."
        />

        <div className="ways">
          {/* Self-hosted: traegt den Signal-Ton */}
          <div className="ways-card is-oss">
            <div className="ways-top">
              <span className="ways-name">Self-hosted</span>
              <span className="ways-price">€0</span>
            </div>
            <h3 className="t-h3">On your hardware, without an account</h3>
            <p className="t-body-s">
              Docker Compose on a Linux host. Your documents, vectors and search stay in your
              network, and the model is any OpenAI-compatible endpoint you already have a key for.
            </p>
            <ul className="ways-list">
              {[
                "No account, no billing, no seat limits",
                "Your own model key, your own data directory",
                "Postgres, search and embeddings on your host",
                "Backups and updates are yours to run",
              ].map((item) => (
                <li key={item}>
                  <Check className="mt-1 h-[18px] w-[18px] flex-shrink-0 text-[var(--success)]" />
                  <span className="t-body-s text-[var(--ink)]">{item}</span>
                </li>
              ))}
            </ul>
            <Link href="/self-host" className="ways-foot">
              Read the self-hosting guide
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Managed: neutral, damit die Seite nicht zwei Gewinner behauptet */}
          <div className="ways-card">
            <div className="ways-top">
              <span className="ways-name">Managed</span>
              <span className="ways-price">from €0</span>
            </div>
            <h3 className="t-h3">On ours, with the ops done for you</h3>
            <p className="t-body-s">
              We run the same stack on EU servers, keep it updated and answer the support mail.
              Start free, upgrade when the library grows.
            </p>
            <ul className="ways-list">
              {[
                "Hosted in the EU, no AI training on your data",
                "Updates, backups and monitoring included",
                "Browser extension, REST API and MCP endpoint",
                "Cancel any time, export your documents",
              ].map((item) => (
                <li key={item}>
                  <Check className="mt-1 h-[18px] w-[18px] flex-shrink-0 text-[var(--success)]" />
                  <span className="t-body-s text-[var(--ink)]">{item}</span>
                </li>
              ))}
            </ul>
            <Link href="#pricing" className="ways-foot">
              See the managed plans
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </Section>

      {/* Pricing: drei gleich breite Karten, Label im Karteninneren (02.7).
          Kopf sagt jetzt, wofuer die Tarife gelten: der gehostete Betrieb. */}
      <Section id="pricing">
          <SectionHead
            title="Managed hosting"
            lede="Self-hosting costs nothing. These plans are for people who would rather not run a server."
          />

          <div className="pgrid">
            {/* Starter */}
            <div className="pcard">
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h3 className="t-h3">Starter</h3>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="t-figure text-[var(--ink)]">€0</span>
                  <span className="t-caption">/month</span>
                </div>
              </div>

              <ul className="space-y-3">
                {[
                  "50 documents",
                  "100 searches/month",
                  "Browser extension (Chrome/Firefox)",
                  "Full REST API & OAuth 2.0 access",
                  "MCP protocol support",
                  "Access from any AI model",
                  "EU-only data storage infrastructure",
                ].map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 text-[var(--success)]" />
                    <span className="t-body-s text-[var(--ink)]">{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto border-t border-[var(--card-hair)] pt-4">
                <p className="t-caption text-center">SOC 2 controls. EU data residency.</p>
              </div>

              <Link href="/signup" className="block">
                <Button variant="secondary" className="w-full">
                  Start Free
                </Button>
              </Link>
            </div>

            {/* Professional, die empfohlene Spalte: Kante --signal-line, Label innen, kein Halo */}
            <div className="pcard is-rec">
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h3 className="t-h3">Pro</h3>
                  <span className="t-label text-[var(--signal)]">Recommended</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="t-figure text-[var(--ink)]">€5</span>
                  <span className="t-caption">/month</span>
                </div>
              </div>

              <ul className="space-y-3">
                {[
                  "1,000 documents",
                  "10,000 searches/month",
                  "Browser extension (Chrome/Firefox)",
                  "Full REST API & OAuth 2.0 access",
                  "Access from any AI model",
                  "MCP protocol support",
                  "EU-only data storage infrastructure",
                  "Priority support",
                ].map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 text-[var(--success)]" />
                    <span className="t-body-s text-[var(--ink)]">{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto border-t border-[var(--card-hair)] pt-4">
                <p className="t-caption text-center">SOC 2 controls. EU data residency.</p>
              </div>

              <Link href="/signup?plan=professional" className="block">
                <Button className="w-full">Create Account</Button>
              </Link>
            </div>

            {/* Pro Plus */}
            <div className="pcard">
              <div>
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <h3 className="t-h3">Pro Plus</h3>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="t-figure text-[var(--ink)]">€15</span>
                  <span className="t-caption">/month</span>
                </div>
              </div>

              <ul className="space-y-3">
                {[
                  "5,000 documents",
                  "50,000 searches/month",
                  "Browser extension (Chrome/Firefox)",
                  "Full REST API & OAuth 2.0 access",
                  "Access from any AI model",
                  "MCP protocol support",
                  "EU-only data storage infrastructure",
                  "Priority support",
                ].map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 text-[var(--success)]" />
                    <span className="t-body-s text-[var(--ink)]">{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto border-t border-[var(--card-hair)] pt-4">
                <p className="t-caption text-center">SOC 2 controls. EU data residency.</p>
              </div>

              <Link href="/signup?plan=team" className="block">
                <Button variant="secondary" className="w-full">
                  Create Account
                </Button>
              </Link>
            </div>
          </div>

          {/* Der kostenlose Weg als Band, keine vierte Karte: sonst streiten sich
              drei Preise und ein Preis von 0 um dieselbe Aufmerksamkeit. */}
          <div className="oss-band">
            <div className="oss-band-copy">
              <h3 className="t-h3 mb-1">Or run the whole thing yourself, free forever</h3>
              <p className="t-body-s">
                AGPL-3.0 on GitHub. Docker Compose on a Linux host, your own model key, no account
                and no billing.
              </p>
            </div>
            <Link href="/self-host" className="flex-shrink-0">
              <Button variant="secondary">Self-hosting guide</Button>
            </Link>
          </div>
      </Section>

      {/* Vertrauenszeile: die zwei Saetze, die eine Kaufentscheidung blockieren,
          vorwegnehmen (02.7). Eine Zeile, drei Fakten, Haarlinien, 96 oben/unten. */}
      <Section id="trust" tight>
        <div className="trust">
          <p className="t-body trust-item text-[var(--ink-2)]">SOC 2 controls.</p>
          <p className="t-body trust-item text-[var(--ink-2)]">EU data residency.</p>
          <p className="t-body trust-item text-[var(--ink-2)]">
            AGPL-3.0 source, on GitHub.
          </p>
          <p className="t-body trust-item text-[var(--ink-2)]">
            Limits count documents and searches, never pages.
          </p>
        </div>

        {/* Verifizierbare Datenstandorte: gehoert zur Vertrauensflaeche, keine eigene Sektion */}
        <div className="mt-12">
          <DataLocationVerification />
        </div>
      </Section>

      <Footer />
    </div>
  );
}
